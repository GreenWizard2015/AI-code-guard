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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("TypeScript namespace file rules", () => {
	test("allows imports and one namespace only", () => {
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
			reporting_root: process.cwd(),
		});
		const violations = test_fixture.with_lint_request(
			configuration,
			{
				"valid-namespace.ts": [
					"import { value } from './value';",
					"namespace Scope {",
					"\texport const result = value;",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-namespace-file")).toHaveLength(0);
	});

	test("rejects multiple namespaces and code outside the namespace", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"invalid-namespace.ts": ["namespace First {}", "namespace Second {}", "const outside = 1;"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "typescript-namespace-file")).toHaveLength(1);
	});

	test("counts nested namespace declarations", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"nested-namespace.ts": ["namespace Outer {", "\texport namespace Inner {}", "}"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) => item.rule_id() === "typescript-namespace-file").map((item) => item.line()),
		).toEqual([2]);
	});

	test("applies ordinary TypeScript rules inside the namespace", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"namespace-content.ts": [
					"namespace Scope {",
					"\texport function read(value: unknown): any {",
					"\t\treturn value;",
					"\t}",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((item) => item.rule_id() === "type-info")).toBe(true);
		expect(violations.some((item) => item.rule_id() === "typescript-unknown-parameter-type")).toBe(true);
	});

	test("preserves namespace discovery for malformed nested declarations", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = test_fixture.with_lint_request(
			test_fixture.lint_configuration(),
			{
				"ordinary.ts": [
					"// namespace appears only as a comment",
					'const label = "module";',
					"function read() { return 1; }",
				].join("\n"),
				"malformed.ts": ["function read() {", "\tnamespace Nested {}", "}"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.filter((item) => item.rule_id() === "typescript-namespace-file").map((item) => item.file()),
		).toEqual(["malformed.ts"]);
	});
});
