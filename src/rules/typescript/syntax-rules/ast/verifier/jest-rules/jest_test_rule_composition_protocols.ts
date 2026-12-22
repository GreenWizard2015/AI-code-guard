import type { ViolationContract } from "src/reporting_protocols";
import type { CallableConsumer } from "src/runtime_types";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { JestSuite } from "src/types";
import type ts from "typescript";

/** Responsibilities: _Jest rule composition behavior_. **/
export interface JestTestRuleComposerContract {
	suite_membership_violations(): ViolationContract[];
	production_violations(resolver: TypeScriptModuleResolverContract): ViolationContract[];
}

/** Responsibilities: _Jest violation collection behavior_. **/
export interface JestTestRuleViolationsContract {
	rule_violations(): ViolationContract[];
}

/** Responsibilities: _Jest suite collection behavior_. **/
export interface JestSuiteCollectorContract {
	with_callback(node: ts.CallExpression, consumer: CallableConsumer): void;
	suites(source_file: ts.SourceFile): JestSuite[];
	tests_without_suite(source_file: ts.SourceFile): readonly ts.CallExpression[];
}

/** Responsibilities: _Jest diagnostic violation behavior_. **/
export interface JestDiagnosticRuleContract {
	violation(file: string, line: number): ViolationContract;
}

/** Responsibilities: _Jest suite policy behavior_. **/
export interface JestTestSuitePolicyContract {
	append_violations(suites: readonly JestSuite[], violations: ViolationContract[]): void;
}

/** Responsibilities: _Jest execution dependency behavior_. **/
export interface JestExecutionDependencyRulesContract {
	time_dependency_violations(): ViolationContract[];
	order_dependency_violations(): ViolationContract[];
}

/** Responsibilities: _Jest test type checks_. **/
export interface JestTestTypeChecksContract {
	append(test: ts.CallExpression): ViolationContract[];
}
