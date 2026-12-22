import { JEST_DESCRIBE_NAME } from "src/constants";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { JestSuiteCollector } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_suite_collector";
import type { JestSuiteCollectorContract } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_protocols";
import type { JestSuiteAliases } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";

/** Responsibilities: _Jest alias setup_, _suite collector composition_. **/
export class JestSuiteAliasComposition {
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _describe_aliases: TypeScriptExpressionAliasesContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _test_aliases: TypeScriptExpressionAliasesContract;
	private readonly _it_aliases: TypeScriptExpressionAliasesContract;

	/** Responsibilities: _Jest static expression values_. **/
	private static_values(alias_values: TypeScriptExpressionAliasesContract): StaticExpressionValuesContract {
		return new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(this._expression_names, this._ast_adapters.expressions),
			new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
			this._expression_names,
			alias_values,
			this._declaration_index,
		);
	}

	/** Responsibilities: _Jest suite collector_. **/
	private create_suite_collector(
		describe_aliases: TypeScriptExpressionAliasesContract,
		test_aliases: TypeScriptExpressionAliasesContract,
		it_aliases: TypeScriptExpressionAliasesContract,
		static_values: StaticExpressionValuesContract,
	): JestSuiteCollectorContract {
		return new JestSuiteCollector(
			describe_aliases,
			test_aliases,
			it_aliases,
			static_values,
			this._ast_adapters,
		);
	}

	/** Responsibilities: _Jest composition initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, expression_names: ExpressionNamesContract) {
		this._declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapters);
		this._expression_names = expression_names;
		this._ast_adapters = ast_adapters;
		this._expect_aliases = new TypeScriptExpressionAliases(
			"expect",
			this._declaration_index,
			this._expression_names,
			ast_adapters.expressions,
		);
		this._describe_aliases = new TypeScriptExpressionAliases(
			JEST_DESCRIBE_NAME,
			this._declaration_index,
			this._expression_names,
			ast_adapters.expressions,
		);
		this._expression_aliases = new TypeScriptExpressionAliases(
			"",
			this._declaration_index,
			this._expression_names,
			ast_adapters.expressions,
		);
		this._test_aliases = new TypeScriptExpressionAliases(
			"test",
			this._declaration_index,
			this._expression_names,
			ast_adapters.expressions,
		);
		this._it_aliases = new TypeScriptExpressionAliases(
			"it",
			this._declaration_index,
			this._expression_names,
			ast_adapters.expressions,
		);
	}

	/** Responsibilities: _Jest suite alias composition_. **/
	public compose(): JestSuiteAliases {
		return { suite_collector: this.suite_collector(), expect_aliases: this._expect_aliases };
	}

	/** Responsibilities: _Jest suite collection_. **/
	public suite_collector(): JestSuiteCollectorContract {
		const static_values = this.static_values(this._expression_aliases);
		return this.create_suite_collector(
			this._describe_aliases,
			this._test_aliases,
			this._it_aliases,
			static_values,
		);
	}
}
