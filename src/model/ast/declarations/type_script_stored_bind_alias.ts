import type {
	StoredAliasDeclarationIndexContract,
	TypeScriptStoredBindAliasContract,
} from "src/parser/analysis/protocols";
import { TypeScriptStoredBindCall } from "src/parser/analysis/type_script_stored_bind_call";
import type { CallableStaticValueResolver } from "src/runtime_types";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptStoredBindAliasAdapters } from "src/model/types";
import type ts from "typescript";

/** Responsibilities: _bind alias classification_, _target member contract_. **/
export class TypeScriptStoredBindAlias implements TypeScriptStoredBindAliasContract {
	private readonly _alias_declarations: StoredAliasDeclarationIndexContract;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _bind context literal classification_. **/
	private nonliteral_context(context: ts.Expression): boolean {
		if (this._expressions.shape.is_object_literal(context)) {
			return false;
		}
		return !this._expressions.shape.is_array_literal(context);
	}

	/** Responsibilities: _source alias cache initialization_. **/
	public constructor(
		alias_declarations: StoredAliasDeclarationIndexContract,
		ast_adapters: TypeScriptStoredBindAliasAdapters,
	) {
		this._alias_declarations = alias_declarations;
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _bind target boundary_. **/
	public target_member(expression: ts.Expression, node: ts.CallExpression): boolean {
		if (!this._expressions.shape.is_property_access(expression)) {
			return false;
		}
		if (expression.name.text !== "bind" || node.arguments.length === 0) {
			return false;
		}
		for (const context of node.arguments) {
			return this.nonliteral_context(context);
		}
		return false;
	}

	/** Responsibilities: _bind invocation classification_. **/
	public matches(
		node: ts.Node,
		expression: ts.Expression,
		member_aliases: TypeScriptMemberAliasesContract,
		static_value: CallableStaticValueResolver,
	): boolean {
		if (!this._expressions.shape.is_call_expression(node)) {
			return false;
		}
		const invocation = new TypeScriptStoredBindCall({
			node,
			expression,
			member_aliases,
			static_value,
			alias_declarations: this._alias_declarations,
			expressions: this._expressions,
		});
		return invocation.matches();
	}
}
