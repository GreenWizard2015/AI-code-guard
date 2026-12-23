import { TEST_PATH_SUFFIXES } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { JestSuiteAliasComposition } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_suite_alias_composition";
import type { JestTestRuleComposerContract } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_protocols";
import type {
	JestSuiteAliases,
	JestTestRuleComposerOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_types";
import { JestTestRuleViolations } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_violations";
import { JestTestProductionUsage } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/jest_test_production_usage";
import type {
	JestProductionUsageAstAdapters,
	JestTestProductionUsageContract,
	JestTestProductionUsageOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { JestTestRulesContract } from "src/testing_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";

/** Responsibilities: _Jest rule assembly_, _test violation aggregation_. **/
export class JestTestRuleComposition implements JestTestRuleComposerContract, JestTestRulesContract {
	private readonly _options: JestTestRuleComposerOptions;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _production usage analysis setup_. **/
	private production_usage(
		usage_resolver: TypeScriptModuleResolverContract,
		aliases: JestSuiteAliases,
	): JestTestProductionUsageContract {
		const options: JestTestProductionUsageOptions = {
			suite_collector: aliases.suite_collector,
			test_path_syntax: new TestPathSyntax(TEST_PATH_SUFFIXES),
			file: this._options.file,
			source_file: this._options.source_file,
			resolver: usage_resolver,
		};
		const ast_adapters: JestProductionUsageAstAdapters = {
			declarations: this._ast_adapters.declarations,
			expressions: this._ast_adapters.expressions,
			module_bindings: this._ast_adapters.module_analysis.module_bindings,
			traversal: this._ast_adapters.compiler.traversal,
		};
		return new JestTestProductionUsage(options, ast_adapters);
	}

	/** Responsibilities: _Jest composition initialization_. **/
	public constructor(options: JestTestRuleComposerOptions) {
		this._options = options;
		this._ast_adapters = options.ast_adapters;
	}

	/** Responsibilities: _Jest violation aggregation_. **/
	public append_violations(violations: ViolationContract[], resolver: TypeScriptModuleResolverContract): void {
		violations.push(...this.suite_membership_violations());
		violations.push(...this.production_violations(resolver));
		const alias_composition = new JestSuiteAliasComposition(this._ast_adapters, this._options.expression_names);
		const aliases = alias_composition.compose();
		const rule_violations = new JestTestRuleViolations(this._options, aliases, this._ast_adapters);
		violations.push(...rule_violations.rule_violations());
	}

	/** Responsibilities: _Jest suite membership violations_. **/
	public suite_membership_violations(): ViolationContract[] {
		const alias_composition = new JestSuiteAliasComposition(this._ast_adapters, this._options.expression_names);
		const aliases = alias_composition.compose();
		const root_tests = aliases.suite_collector.tests_without_suite(this._options.source_file);
		const rule = new DiagnosticRule("typescript-jest-test-in-describe");
		const violations: ViolationContract[] = [];
		for (const root_test of root_tests) {
			const line =
				this._options.source_file.getLineAndCharacterOfPosition(root_test.getStart(this._options.source_file)).line + 1;
			violations.push(rule.violation(this._options.file, line));
		}
		return violations;
	}

	/** Responsibilities: _Jest production usage violations_. **/
	public production_violations(resolver: TypeScriptModuleResolverContract): ViolationContract[] {
		const alias_composition = new JestSuiteAliasComposition(this._ast_adapters, this._options.expression_names);
		const aliases = alias_composition.compose();
		const suites = aliases.suite_collector.suites(this._options.source_file);
		const production_usage = this.production_usage(resolver, aliases);
		const imports = production_usage.production_imports();
		const tests = suites.flatMap((suite) => suite.tests);
		return this._options.stage_timer.measure("rule.test-production-usage.typescript", () =>
			production_usage.violations(imports, tests),
		);
	}
}

export { JestTestRuleComposition as JestTestRuleComposer, JestTestRuleComposition as JestTestRules };
