import type { JestSuite } from "src/types";
import type { JestSuiteCollectorContract } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { JestBindingIndexContract } from "src/testing_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest suite alias dependencies_. **/
export type JestSuiteAliases = {
	readonly suite_collector: JestSuiteCollectorContract;
	readonly expect_aliases: TypeScriptExpressionAliasesContract;
};

/** Responsibilities: _Jest suite policy inputs_. **/
export type JestSuitePolicyRequest = {
	readonly aliases: JestSuiteAliases;
	readonly suites: JestSuite[];
};

/** Responsibilities: _Jest execution dependency inputs_. **/
export type JestExecutionDependencyRequest = {
	readonly suite_collector: JestSuiteCollectorContract;
	readonly ordered_suites: JestSuite[];
};

/** Responsibilities: _Jest test type analysis inputs_. **/
export type JestTestTypeRequest = {
	readonly aliases: JestSuiteAliases;
	readonly test_suites: JestSuite[];
};

/** Responsibilities: _Jest rule composition inputs_. **/
export type JestTestRuleComposerOptions = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly bindings: JestBindingIndexContract;
	readonly stage_timer: LintStageTimerContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
	readonly expression_names: ExpressionNamesContract;
};
