import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("Python conditional type alias rule", () => {
	test("reports conditional type declarations across branch shapes", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration: LintRunConfiguration = fixture.lint_configuration();
		const execution = fixture.with_lint_request(
			lint_configuration,
			{
				"case-01.py":
					"if runtime_mode:\n    FirstValue: Alias = Request | Cache\nelse:\n    RuntimeValue: Alias = Request",
				"case-02.py": "if enabled:\n    ResultType: AliasMarker = RuntimeType",
				"case-03.py": "if enabled:\n    value = load_value()\nelse:\n    ResultType: AliasMarker = package.RuntimeType",
				"case-04.py": "if enabled:\n    ResultType: AliasMarker = list[RuntimeType]",
				"case-05.py":
					"if enabled:\n    UnionType: AliasMarker = FirstType | SecondType\n    IntersectionType: AliasMarker = FirstType & SecondType",
				"case-06.py":
					"if first_mode:\n    value = load_value()\nelif second_mode:\n    ResultType: AliasMarker = RuntimeType",
				"case-07.py": "if outer_mode:\n    if inner_mode:\n        ResultType: AliasMarker = RuntimeType",
				"case-08.py": "if runtime_mode:\n    with context:\n        ResultType = RuntimeType | FallbackType",
				"case-09.py": "if runtime_mode:\n    Value = int\nelse:\n    Value = str",
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode),
		);
		const reported_files = execution.report.violations
			.filter((violation) => violation.rule_id() === "python-conditional-type-alias")
			.map((violation) => violation.file().split("/").at(-1));

		expect(Object.fromEntries(reported_files.map((file) => [file, true]))).toEqual({
			"case-01.py": true,
			"case-02.py": true,
			"case-03.py": true,
			"case-04.py": true,
			"case-05.py": true,
			"case-06.py": true,
			"case-07.py": true,
			"case-08.py": true,
			"case-09.py": true,
		});
	});

	test("allows runtime assignments and annotations without values", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const execution = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"ordinary-branch.py": "if runtime_mode:\n    value = load_value()\nelse:\n    value = fallback_value()",
				"typed-runtime.py": "if enabled:\n    value: FirstType = first_value",
				"annotation-only.py": "if enabled:\n    ResultType: AliasMarker",
				"lowercase-value.py": "if enabled:\n    result_type: AliasMarker = RuntimeType",
			},
			(production_lint_configuration, options, mode) =>
				LintRunConfiguration.prototype.lint_report.call(production_lint_configuration, options, mode),
		);

		expect(
			execution.report.violations.filter((violation) => violation.rule_id() === "python-conditional-type-alias"),
		).toHaveLength(0);
	});
});
