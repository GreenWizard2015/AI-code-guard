import type { RuntimePatchConstructorFieldAnalysisOptions } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _constructor field initialization_, _constructor member ownership_, _function scope boundaries_. **/
export class RuntimePatchConstructorFieldAnalysis {
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _constructor member detection_. **/
	private constructor_has_member(constructor_node: ts.ConstructorDeclaration, field_name: string): boolean {
		const owner = constructor_node.parent;
		if (!this._callable_declarations.is_class_like(owner)) {
			return false;
		}
		return owner.members.some((member) => this.named_constructor_member(member, field_name));
	}

	/** Responsibilities: _named constructor member matching_. **/
	private named_constructor_member(member: ts.ClassElement, field_name: string): boolean {
		const is_callable_member =
			this._callable_declarations.is_method_declaration(member) ||
			this._callable_declarations.is_get_accessor(member) ||
			this._callable_declarations.is_set_accessor(member);
		if (!is_callable_member) {
			return false;
		}
		return this._typescript.syntax.identifier(member.name).visit(
			(name) => name.text === field_name,
			() => false,
		);
	}

	/** Responsibilities: _constructor field analysis initialization_. **/
	public constructor(options: RuntimePatchConstructorFieldAnalysisOptions) {
		this._callable_declarations = options.ast_adapters.declarations.callables;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._typescript = options.ast_adapters.typescript;
		this._function_like_kinds = new Set([
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
		]);
	}

	/** Responsibilities: _field initialization constructor ownership_. **/
	public constructor_field_owner(target: ts.PropertyAccessExpression): boolean {
		let owner: ts.Node | undefined = target.parent.parent;
		while (owner !== undefined) {
			if (this._callable_declarations.is_constructor_declaration(owner)) {
				return !this.constructor_has_member(owner, target.name.text);
			}
			if (this._function_like_kinds.has(owner.kind)) {
				return false;
			}
			owner = owner.parent;
		}
		return false;
	}

	/** Responsibilities: _constructor field assignment classification_. **/
	public field_initialization(target: ts.Node): boolean {
		if (!this._expression_shape.is_property_access(target)) {
			return false;
		}
		if (target.expression.kind !== ts.SyntaxKind.ThisKeyword) {
			return false;
		}
		return this.constructor_field_owner(target);
	}
}
