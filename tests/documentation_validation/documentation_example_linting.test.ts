import { describe, expect, test } from "@jest/globals";
import { RULE_DATA_BY_ID } from "constants/constants";
import { CliDocumentationValidation } from "documentation_validation/cli_documentation_validation";
import { DocumentationExampleOutcome } from "documentation_validation/examples/documentation_example_outcome";
import { DocumentationLanguage, ExampleKind } from "documentation_validation/types";
import type { DocumentationExample } from "documentation_validation/types";
import { DocumentationValidationSession } from "src/core/support/documentation_validation_session";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";
import { PYTHON_RULE_EXAMPLES, TYPESCRIPT_RULE_EXAMPLES } from "tests/documentation_validation/constants";
import { DocumentationExampleExecutorProbe } from "tests/documentation_validation/documentation_example_executor_probe";
import { DocumentationProjectFixture } from "tests/documentation_validation/documentation_project_fixture";

describe("documentation example linting with real analyzers", () => {
	test("ignores diagnostics unrelated to the documented rule", () => {
		const example: DocumentationExample = {
			rule_id: "class-min-size",
			kind: ExampleKind.GOOD,
			language: DocumentationLanguage.TYPESCRIPT,
			index: 1,
			text: "",
			source_files: [],
		};
		const violation: ViolationContract = {
			file: () => "src/example.ts",
			line: () => 2,
			message: () => "unrelated project-wide API usage",
			hint: () => "",
			rule_id: () => "module-api-adapter-protocol",
			scope_category: () => "project",
		};
		const outcome = new DocumentationExampleOutcome(example, [violation], []);

		expect({ passed: outcome.passes(), violations: outcome.violations() }).toEqual({ passed: true, violations: [] });
	});

	test("validates target diagnostics and clean examples once for both languages", async () => {
		const fixture = new DocumentationProjectFixture();
		const project = fixture.create(
			"documentation-validation-",
			new Map(
				Object.entries({
					"docs/rules/typescript/empty-error-handler.md": TYPESCRIPT_RULE_EXAMPLES,
					"docs/rules/python/empty-error-handler.md": PYTHON_RULE_EXAMPLES,
				}),
			),
			new NodePathAdapter(),
		);
		const executor = new DocumentationExampleExecutorProbe({ stdout: "ready\n", exit_code: 0 });
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = test_fixture.lint_configuration();
		const lint_runner = new DocumentationValidationSession(configuration, configuration, new NodePathAdapter());
		const rule_ids = [...RULE_DATA_BY_ID.keys()];
		const validator = new CliDocumentationValidation({
			root: project._root,
			rule_ids,
			lint_runner,
			executor,
			source_io: project._source_io,
			path_adapter: new NodePathAdapter(),
		});
		const validation = await lint_runner.with_worker(async () => validator.validate(["empty-error-handler"]));
		const good_results = validation.results
			.filter(({ example }) => example.kind === ExampleKind.GOOD)
			.map(({ example, violations }) => [
				example.language,
				violations.map((violation) => [violation.rule_id(), violation.file(), violation.line()]),
			]);
		const all_results = Object.fromEntries(
			validation.results.map(({ example, passed }) => [
				`${example.kind.toLowerCase()}_${example.language}`,
				{ kind: example.kind, language: example.language, passed },
			]),
		);
		const target_diagnostics = Object.fromEntries(
			validation.results.map(({ example, violations }) => {
				let target_diagnostic_found: boolean;
				if (example.kind === ExampleKind.BAD) {
					target_diagnostic_found = violations.some((violation) => violation.rule_id() === "empty-error-handler");
				} else {
					target_diagnostic_found = violations.length === 0;
				}
				return [`${example.kind.toLowerCase()}_${example.language}`, target_diagnostic_found];
			}),
		);
		const unrelated_diagnostics = validation.results
			.filter(({ example }) => !example.rule_id.startsWith("responsibilities"))
			.flatMap(({ violations }) => violations)
			.filter((violation) => violation.rule_id().startsWith("responsibilities"));

		expect({
			good_results,
			all_results,
			document_statuses: validation.document_statuses,
			target_diagnostics,
			unrelated_diagnostics,
		}).toEqual({
			good_results: [
				["ts", []],
				["py", []],
			],
			all_results: {
				bad_ts: { kind: "Bad", language: "ts", passed: true },
				good_ts: { kind: "Good", language: "ts", passed: true },
				bad_py: { kind: "Bad", language: "py", passed: true },
				good_py: { kind: "Good", language: "py", passed: true },
			},
			document_statuses: [
				{ file_name: "docs/rules/typescript/empty-error-handler.md", passed: true },
				{ file_name: "docs/rules/python/empty-error-handler.md", passed: true },
			],
			target_diagnostics: { bad_ts: true, good_ts: true, bad_py: true, good_py: true },
			unrelated_diagnostics: [],
		});
	});

	test("lints TypeScript and Python virtual sources and retains unresolved-import diagnostics", async () => {
		const typescript_root = "/virtual/ai-code-guard-virtual-typescript";
		const python_root = "/virtual/ai-code-guard-virtual-python";
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = test_fixture.lint_configuration();
		const lint_runner = new DocumentationValidationSession(configuration, configuration, new NodePathAdapter());
		const result = await lint_runner.with_worker(() =>
			Promise.resolve().then(() => {
				const typescript_violations = lint_runner.lint(typescript_root, "src/service.ts", "missing-import", [
					{ path: "src/service.ts", text: "import { Item } from './deleted';\nexport { Item };\n" },
					{ path: "src/other.ts", text: "export class Other {}\n" },
				]);
				const python_violations = lint_runner.lint(python_root, "src/cli.py", "empty-error-handler", [
					{
						path: "src/cli.py",
						text: "if __name__ == '__main__':\n    try:\n        work()\n    except OSError:\n        pass\n",
					},
				]);
				return { typescript_violations, python_violations };
			}),
		);

		expect({
			missing_import: result.typescript_violations.some((violation) => violation.rule_id() === "missing-import"),
			python_rule: result.python_violations.some((violation) => violation.rule_id() === "empty-error-handler"),
		}).toEqual({ missing_import: true, python_rule: true });
	});
});
