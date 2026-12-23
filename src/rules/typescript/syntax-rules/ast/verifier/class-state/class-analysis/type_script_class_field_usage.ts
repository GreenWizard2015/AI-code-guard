import { TypeScriptClassDecisionFields } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/class-analysis/type_script_class_decision_fields";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstCompilerDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	CallableTypeScriptAstNodeAction,
	TypeScriptClassFieldAnalysisContract,
	TypeScriptClassFieldReadIndex,
} from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _field usage_, _field type analysis_. **/
export class TypeScriptClassFieldUsage implements TypeScriptClassFieldAnalysisContract {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _used_fields: Set<string>;
	private readonly _decision_fields: TypeScriptClassDecisionFields;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _compiler: TypeScriptAstCompilerDependencies;

	/** Responsibilities: _destructured field usage_. **/
	private index_destructured_reads(declaration: ts.VariableDeclaration): void {
		if (!this._declarations.members.is_object_pattern(declaration.name)) {
			return;
		}
		const initializer = declaration.initializer;
		if (initializer === undefined || initializer.kind !== ts.SyntaxKind.ThisKeyword) {
			return;
		}
		const scope = this.binding_scope(declaration);
		for (const element of declaration.name.elements) {
			this.index_destructured_element(element, scope);
		}
	}

	/** Responsibilities: _destructured element indexing_. **/
	private index_destructured_element(element: ts.BindingElement, scope: ts.Node): void {
		if (!this._expressions.shape.is_identifier(element.name)) {
			return;
		}
		const field_name = element.propertyName;
		if (field_name !== undefined && !this._expressions.shape.is_identifier(field_name)) {
			return;
		}
		let field = element.name.text;
		if (field_name !== undefined) {
			field = field_name.text;
		}
		if (this.binding_is_used(scope, element.name)) {
			this._used_fields.add(field);
		}
	}

	/** Responsibilities: _local binding scope lookup_. **/
	private binding_scope(declaration: ts.VariableDeclaration): ts.Node {
		let current: ts.Node | undefined = declaration.parent;
		while (current !== undefined) {
			const function_scope = this._typescript.callable_declaration.function_like(current).visit(
				() => true,
				() => false,
			);
			if (function_scope) {
				return current;
			}
			const class_scope = this._typescript.declaration_structure.class_like(current).visit(
				() => true,
				() => false,
			);
			if (class_scope) {
				return current;
			}
			current = current.parent;
		}
		return this._declaration;
	}

	/** Responsibilities: _destructured binding usage detection_. **/
	private binding_is_used(scope: ts.Node, binding: ts.Identifier): boolean {
		let used = false;
		this.visit(scope, (node) => {
			if (!this._expressions.shape.is_identifier(node)) {
				return;
			}
			if (node.text !== binding.text) {
				return;
			}
			used = this.record_binding_use(node, used);
		});
		return used;
	}

	/** Responsibilities: _binding usage index_. **/
	private record_binding_use(node: ts.Identifier, used: boolean): boolean {
		if (this.is_binding_declaration(node)) {
			return used;
		}
		return true;
	}

	/** Responsibilities: _binding declaration exclusion_. **/
	private is_binding_declaration(identifier: ts.Identifier): boolean {
		const parent = identifier.parent;
		if (this._expressions.shape.is_property_access(parent) && parent.name === identifier) {
			return true;
		}
		if (this._declarations.members.is_binding_element(parent) && parent.name === identifier) {
			return true;
		}
		if (this._declarations.members.is_variable_declaration(parent) && parent.name === identifier) {
			return true;
		}
		return this._typescript.expression_shape.property_assignment(parent).visit(
			(assignment) => assignment.name === identifier,
			() => false,
		);
	}

	/** Responsibilities: _AST node traversal_. **/
	private visit(root: ts.Node, action: CallableTypeScriptAstNodeAction): void {
		const pending: ts.Node[] = [root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			action(node);
			this._compiler.traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
	}

	/** Responsibilities: _instance field root lookup_. **/
	private instance_field_name(expression: ts.PropertyAccessExpression): string {
		let current: ts.Expression = expression;
		let field = expression.name.text;
		while (this._expressions.shape.is_property_access(current)) {
			field = current.name.text;
			current = current.expression;
			if (current.kind === ts.SyntaxKind.ThisKeyword) {
				return field;
			}
		}
		return "";
	}

	/** Responsibilities: _assignment target recognition_. **/
	private direct_assignment_target(node: ts.PropertyAccessExpression): boolean {
		const parent = node.parent;
		return this._typescript.expression_construction.binary_expression(parent).visit(
			(assignment) => {
				if (assignment.left !== node) {
					return false;
				}
				const direct_field = node.expression.kind === ts.SyntaxKind.ThisKeyword;
				const plain_assignment = assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken;
				return direct_field && plain_assignment;
			},
			() => false,
		);
	}

	/** Responsibilities: _class field analysis initialization_. **/
	public constructor(declaration: ts.ClassLikeDeclaration, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._declaration = declaration;
		this._declarations = ast_adapters.declarations;
		this._expressions = ast_adapters.expressions;
		this._typescript = ast_adapters.typescript;
		this._compiler = ast_adapters.compiler;
		this._used_fields = new Set();
		this._decision_fields = new TypeScriptClassDecisionFields(declaration, ast_adapters);
	}

	/** Responsibilities: _field usage indexing_. **/
	public collect(): TypeScriptClassFieldReadIndex {
		const decisions = this._decision_fields.collect();
		this.visit(this._declaration, (node) => {
			if (this._declarations.members.is_variable_declaration(node)) {
				this.index_destructured_reads(node);
			}
			if (this._expressions.shape.is_property_access(node)) {
				const field = this.instance_field_name(node);
				if (field.length > 0 && !this.direct_assignment_target(node)) {
					this._used_fields.add(field);
				}
			}
		});
		return {
			used_fields: this._used_fields,
			decision_fields: decisions.decision_fields,
			error_context_fields: decisions.error_context_fields,
		};
	}
}
