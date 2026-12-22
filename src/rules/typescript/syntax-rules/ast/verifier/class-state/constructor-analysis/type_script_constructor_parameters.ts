import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptConstructorParametersContract } from "src/typescript_analysis_protocols";
import type { ConstructorLocalValues } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _constructor parameter aliases_, _parameter property classification_. **/
export class TypeScriptConstructorParameters implements TypeScriptConstructorParametersContract {
	private readonly _constructor: ts.ConstructorDeclaration;
	private readonly _parameter_names: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _single constructor node collection_. **/
	private append_local_value(local_node: ts.Node, local_values: ConstructorLocalValues): void {
		this._typescript.member_declaration.variable_declaration(local_node).visit(
			(declaration) => local_values.declarations.push(declaration),
			() => undefined,
		);
		this._typescript.expression_construction.binary_expression(local_node).visit(
			(assignment) => {
				if (assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
					local_values.assignments.push(assignment);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _nested constructor scope exclusion_. **/
	private skip_nested_scope(candidate: ts.Node): boolean {
		return this._typescript.callable_declaration.function_like(candidate).visit(
			() => true,
			() =>
				this._typescript.declaration_structure.class_like(candidate).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _constructor local value traversal_. **/
	private collect_local_values(body: ts.Node): ConstructorLocalValues {
		const local_values: ConstructorLocalValues = { declarations: [], assignments: [] };
		const pending: ts.Node[] = [body];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined || this.skip_nested_scope(node)) {
				continue;
			}
			this.append_local_value(node, local_values);
			this._typescript.traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return local_values;
	}

	/** Responsibilities: _constructor local value collection_. **/
	private local_values(): ConstructorLocalValues {
		const body = this._constructor.body;
		if (body === undefined) {
			return { declarations: [], assignments: [] };
		}
		return this.collect_local_values(body);
	}

	/** Responsibilities: _constructor parameter reference classification_. **/
	private parameter_reference(candidate: ts.Node, names: ReadonlySet<string>): boolean {
		return this._typescript.syntax.identifier(candidate).visit(
			(identifier) => this.value_reference(identifier) && names.has(identifier.text),
			() => false,
		);
	}

	/** Responsibilities: _transitive parameter alias expansion_. **/
	private expand_aliases(local_values: ConstructorLocalValues): void {
		let found_alias = true;
		while (found_alias) {
			found_alias = false;
			for (const declaration of local_values.declarations) {
				found_alias = this.add_alias(declaration) || found_alias;
			}
			for (const assignment of local_values.assignments) {
				found_alias = this.add_assignment_alias(assignment) || found_alias;
			}
		}
	}

	/** Responsibilities: _assigned alias recognition_. **/
	private add_assignment_alias(assignment: ts.BinaryExpression): boolean {
		return this._typescript.syntax.identifier(assignment.left).visit(
			(target) => {
				if (this._parameter_names.has(target.text)) {
					return false;
				}
				if (!this.uses_parameter(assignment.right, this._parameter_names)) {
					return false;
				}
				this._parameter_names.add(target.text);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _declared alias recognition_. **/
	private add_alias(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(declaration.name).visit(
			(target) => {
				if (this._parameter_names.has(target.text)) {
					return false;
				}
				if (!this.uses_parameter(initializer, this._parameter_names)) {
					return false;
				}
				this._parameter_names.add(target.text);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _identifier role classification_. **/
	private value_reference(node: ts.Identifier): boolean {
		const parent = node.parent;
		return this._typescript.expression_shape.property_access_expression(parent).visit(
			(property) => property.name !== node,
			() =>
				this._typescript.expression_shape.property_assignment(parent).visit(
					(assignment) => assignment.name !== node,
					() => true,
				),
		);
	}

	/** Responsibilities: _parameter property modifier recognition_. **/
	private parameter_modifier_kind(kind: ts.SyntaxKind): boolean {
		switch (kind) {
			case ts.SyntaxKind.PublicKeyword:
			case ts.SyntaxKind.PrivateKeyword:
			case ts.SyntaxKind.ProtectedKeyword:
			case ts.SyntaxKind.ReadonlyKeyword:
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _constructor parameter analysis state_. **/
	public constructor(constructor_node: ts.ConstructorDeclaration, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._constructor = constructor_node;
		this._parameter_names = new Set<string>();
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _parameter alias names_. **/
	public parameter_names(): Set<string> {
		this._parameter_names.clear();
		for (const parameter of this._constructor.parameters) {
			this._typescript.syntax.identifier(parameter.name).visit(
				(identifier) => this._parameter_names.add(identifier.text),
				() => undefined,
			);
		}
		this.expand_aliases(this.local_values());
		return new Set(this._parameter_names);
	}

	/** Responsibilities: _parameter property detection_. **/
	public property_modifier(parameter: ts.ParameterDeclaration): boolean {
		return this._typescript.traversal.modifier_target(parameter).visit(
			(node) =>
				this._typescript.traversal.modifiers(node).some((modifier) => this.parameter_modifier_kind(modifier.kind)),
			() => false,
		);
	}

	/** Responsibilities: _constructor input reference detection_. **/
	public uses_parameter(expression: ts.Expression, names: ReadonlySet<string>): boolean {
		const pending: ts.Node[] = [expression];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			if (this.skip_nested_scope(node)) {
				continue;
			}
			if (this.parameter_reference(node, names)) {
				return true;
			}
			this._typescript.traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return false;
	}
}
