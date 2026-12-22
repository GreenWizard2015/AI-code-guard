import { TypeScriptBindingAliases } from "src/parser/type_script_binding_aliases";
import type { TypeScriptExpressionAliasCollectorContract } from "src/parser/typescript-aliases/protocols";
import { TypeScriptObjectAliases } from "src/parser/typescript-aliases/type_script_object_aliases";
import type {
	DeclarationAliasRequest,
	ScopeAliasRequest,
	TypeScriptExpressionAliasCollectorDependencies,
} from "src/parser/typescript-aliases/type_script_expression_alias_collector_types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptObjectAliasesContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _declaration alias collection_, _assignment alias collection_. **/
export class TypeScriptExpressionAliasCollector implements TypeScriptExpressionAliasCollectorContract {
	private readonly _owner: TypeScriptExpressionAliasesContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _binding_aliases: TypeScriptBindingAliases;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _variable declaration alias application_. **/
	private append_declaration_alias(
		request: DeclarationAliasRequest,
	): boolean {
		if (request.node.initializer === undefined) {
			return false;
		}
		if (request.node.name.kind === ts.SyntaxKind.Identifier) {
			return this._owner.append_alias(request.aliases, request.node.name.text, request.node.initializer);
		}
		return this._binding_aliases.append_binding_aliases(
			request.aliases,
			request.node.name,
			request.node.initializer,
			(expression) => request.object_aliases.value({ expression: this._owner.unwrapped(expression) }),
			(name, initializer) => this._owner.append_alias(request.aliases, name, initializer),
		);
	}

	/** Responsibilities: _fixed-point scope alias collection_. **/
	private append_aliases(request: ScopeAliasRequest): void {
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of request.declarations) {
				if (this.append_scope_aliases(
					request.aliases,
					declaration,
					request.scope,
					request.object_aliases,
				)) {
					changed = true;
				}
			}
		}
	}

	/** Responsibilities: _collector initialization_. **/
	public constructor(dependencies: TypeScriptExpressionAliasCollectorDependencies) {
		const owner = dependencies.owner;
		const declaration_index = dependencies.declaration_index;
		const member_declarations = dependencies.member_declarations;
		const expression_names = dependencies.expression_names;
		const expression_shape = dependencies.expression_shape;
		const typescript = dependencies.typescript;
		this._expression_names = expression_names;
		this._binding_aliases = new TypeScriptBindingAliases(this._expression_names);
		this._declaration_index = declaration_index;
		this._member_declarations = member_declarations;
		this._owner = owner;
		this._expression_shape = expression_shape;
		this._typescript = typescript;
		this._function_like_kinds = new Set<ts.SyntaxKind>([
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
	}

	/** Responsibilities: _scope alias names_. **/
	public collect(scope: ts.Node): ReadonlySet<string> {
		const aliases = new Set<string>();
		const object_aliases = new TypeScriptObjectAliases(
			this._declaration_index,
			this._expression_names,
			this._expression_shape,
			this._typescript,
		);
		object_aliases.collect(scope);
		const declarations = this._declaration_index.declarations(scope);
		this.append_aliases({ aliases, declarations, scope, object_aliases });
		return aliases;
	}

	/** Responsibilities: _scope alias declaration application_. **/
	public append_scope_aliases(
		aliases: Set<string>,
		node: ts.Node,
		root: ts.Node,
		object_aliases: TypeScriptObjectAliasesContract,
	): boolean {
		if (node !== root && this._function_like_kinds.has(node.kind)) {
			return false;
		}
		if (this._member_declarations.is_variable_declaration(node)) {
			return this.append_declaration_alias({ aliases, node, object_aliases });
		}
		if (!this._expression_shape.is_binary_expression(node)) {
			return false;
		}
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return false;
		}
		if (!this._expression_shape.is_identifier(node.left)) {
			return false;
		}
		return this._owner.append_alias(aliases, node.left.text, node.right);
	}
}
