import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptProxyExpressions } from "src/rules/typescript/syntax-rules/callables/proxies/type_script_proxy_expressions";
import { RuntimeAliasScope } from "src/rules/typescript/syntax-rules/runtime/aliases/runtime_alias_scope";
import { RuntimeBuiltinAliasAnalysis } from "src/rules/typescript/syntax-rules/runtime/builtins/runtime_builtin_alias_analysis";
import { RuntimeBuiltinPredicates } from "src/rules/typescript/syntax-rules/runtime/builtins/runtime_builtin_predicates";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptBuiltinMutationContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _static expression analysis_, _prototype mutation analysis_. **/
export class ClassValueComposition {
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _static value dependencies_. **/
	public constructor(
		aliases: TypeScriptObjectAliasDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _static expression value analysis_. **/
	public static_expression_values(expression_names: ExpressionNamesContract): StaticExpressionValuesContract {
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			this._aliases,
			expression_names,
			this._ast_adapters.expressions,
		);
		return new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, this._ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
			expression_names,
			expression_aliases,
			this._aliases,
		);
	}

	/** Responsibilities: _prototype mutation analysis_. **/
	public prototype_predicates(
		expression_names: ExpressionNamesContract,
		static_expression_values: StaticExpressionValuesContract,
	): TypeScriptBuiltinMutationContract {
		const proxy_expressions = new TypeScriptProxyExpressions(static_expression_values, this._ast_adapters);
		const alias_analysis = new RuntimeBuiltinAliasAnalysis(
			new RuntimeAliasScope(this._ast_adapters),
			proxy_expressions,
			this._ast_adapters.expressions.shape,
			this._ast_adapters.declarations.members,
			this._ast_adapters.compiler.traversal,
		);
		return new RuntimeBuiltinPredicates({
			declaration_index: this._aliases,
			static_expression_values,
			proxy_expressions,
			alias_analysis,
			expression_names,
			expression_adapters: this._ast_adapters.expressions,
		});
	}
}
