import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

/** Responsibilities: _numeric-name diagnostic reporting_. **/
describe("numeric name lint", () => {
	test("rejects numeric names in TypeScript and Python, including local symbols", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = test_fixture.with_lint_request(
			configuration,
			{
				"source.ts": [
					"type Data2 = string;",
					"class Service2 {",
					"  field2: string;",
					"  method2(parameter2: string): string {",
					"    const local2 = parameter2;",
					"    return local2;",
					"  }",
					"}",
				].join("\n"),
				"source.py": [
					"Data2 = dict[str, str]",
					"class Contract2:",
					"    field3: str",
					"",
					"class Service2:",
					"    field2: str",
					"    def method2(self, parameter2: str) -> str:",
					"        local2 = parameter2",
					"        return local2",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const numeric_violations = violations.filter((violation) => violation.rule_id() === "numeric-name");
		const expected_typescript_locations = [
			"source.ts:1",
			"source.ts:2",
			"source.ts:3",
			"source.ts:4",
			"source.ts:4",
			"source.ts:5",
		];
		const expected_python_locations = [
			"source.py:1",
			"source.py:2",
			"source.py:3",
			"source.py:5",
			"source.py:6",
			"source.py:7",
			"source.py:7",
			"source.py:8",
		];
		expect({
			typescript: numeric_violations
				.filter((violation) => violation.file() === "source.ts")
				.map((violation) => `${violation.file()}:${violation.line()}`)
				.sort(),
			python: numeric_violations
				.filter((violation) => violation.file() === "source.py")
				.map((violation) => `${violation.file()}:${violation.line()}`)
				.sort(),
			messages_match_rule: numeric_violations.every(
				(violation) => violation.message() === "symbol names must not contain numbers",
			),
		}).toEqual({
			typescript: expected_typescript_locations,
			python: expected_python_locations,
			messages_match_rule: true,
		});
	});

	test("allows numeric values when identifiers contain no digits", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"values.ts": 'const version = "v2";\nconst count = 2;\n',
				"values.py": 'version = "v2"\ncount = 2\n',
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const numeric_name_violations = violations.filter((violation) => violation.rule_id() === "numeric-name");

		expect(numeric_name_violations).toEqual([]);
	});
});
