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
import { TypeScriptAssertionListSize } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_assertion_list_size";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("assertion hardcoded list size", () => {
	test("activates for matcher calls and escaped assertion identifiers", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const rule = new TypeScriptAssertionListSize(ast_adapters.dependencies());
		const activation = {
			matcher_call: rule.active_for("actual.toEqual([1, 2, 3]);"),
			escaped_matcher: rule.active_for(String.raw`expect(actual).\u0074oEqual([1, 2, 3]);`),
			braced_matcher: rule.active_for(String.raw`actual.\u{74}oEqual([1, 2, 3]);`),
			escaped_assertion: rule.active_for(String.raw`\u0065xpect(actual).toEqual([1, 2, 3]);`),
			ordinary_source: rule.active_for("const total = values.map((value) => value + 1);"),
		};
		expect(activation).toEqual({
			matcher_call: true,
			escaped_matcher: true,
			braced_matcher: true,
			escaped_assertion: true,
			ordinary_source: false,
		});
	});

	test("reports long arrays in matcher calls without expect or assert", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"tests/matcher.test.ts": ["test('matcher call', () => {", "  actual.toEqual([1, 2, 3]);", "});"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "assertion-list-size");

		expect(findings.map((item) => ({ file: item.file(), line: item.line() }))).toEqual([
			{ file: "tests/matcher.test.ts", line: 2 },
		]);
	});

	test("allows two asserted items but reports three in TypeScript", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"tests/result.test.ts": [
					"test('list size', () => {",
					'  expect([...result.asts.keys()]).toEqual(["first.py", "second.py"]);',
					'  expect([...result.asts.keys()]).toEqual(["first.py", "second.py", "3"]);',
					'  const values = ["first.py", "second.py", "3"];',
					"  expect(values.length).toBe(3);",
					"});",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "assertion-list-size");
		const locations = findings.map((item) => ({ file: item.file(), line: item.line() }));

		expect(locations).toEqual([{ file: "tests/result.test.ts", line: 3 }]);
	});

	test("allows two asserted items but reports three in Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"tests/result_test.py": [
					"import unittest",
					"class TestResult(unittest.TestCase):",
					"    def test_list_size(self):",
					'        self.assertEqual(keys, ["first.py", "second.py"])',
					'        self.assertEqual(keys, ["first.py", "second.py", "3"])',
					'        values = ["first.py", "second.py", "3"]',
					"        self.assertEqual(len(values), 3)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "assertion-list-size");
		const locations = findings.map((item) => ({ file: item.file(), line: item.line() }));

		expect(locations).toEqual([{ file: "tests/result_test.py", line: 5 }]);
	});
});
