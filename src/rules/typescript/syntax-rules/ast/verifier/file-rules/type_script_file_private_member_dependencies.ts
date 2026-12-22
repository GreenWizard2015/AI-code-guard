import type {
	PrivateMemberKeysContract,
	StaticExpressionOperationsContract,
} from "src/shared_services_protocols";
import type {
	TypeScriptStaticArrayKeysContract,
	TypeScriptStaticKeyAliasesContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptStaticKeyAliases } from "src/parser/type_script_static_key_aliases";
import { TypeScriptStaticArrayKeys } from "src/parser/typescript-aliases/callables/static-array/type_script_static_array_keys";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { PrivateMemberKeys } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_member_keys";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";

/** Responsibilities: _static expression operations_, _private member keys_. **/
export class TypeScriptFilePrivateMemberDependencies {
	private readonly _static_expression_operations: StaticExpressionOperationsContract;
	private readonly _member_keys: PrivateMemberKeysContract;

	/** Responsibilities: _private member dependency composition_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, expression_names: ExpressionNamesContract) {
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapters);
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const operations = new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions);
		const static_values = new TypeScriptStaticExpressionValues(
			operations,
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
		const static_array_keys: TypeScriptStaticArrayKeysContract = new TypeScriptStaticArrayKeys(
			declaration_index,
			expression_names,
			ast_adapters.expressions,
		);
		const static_key_aliases: TypeScriptStaticKeyAliasesContract = new TypeScriptStaticKeyAliases({
			declaration_index,
			expression_names,
			expression_aliases,
			static_expression_values: static_values,
			object_literals: ast_adapters.compiler.factories,
			expression_adapters: ast_adapters.expressions,
		});
		this._static_expression_operations = operations;
		this._member_keys = new PrivateMemberKeys(
			static_values,
			static_key_aliases,
			static_array_keys,
			ast_adapters.expressions,
		);
	}

	/** Responsibilities: _static expression operation access_. **/
	public static_expression_operations(): StaticExpressionOperationsContract {
		return this._static_expression_operations;
	}

	/** Responsibilities: _private member key access_. **/
	public member_keys(): PrivateMemberKeysContract {
		return this._member_keys;
	}
}
