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

describe("project lint result collection", () => {
	test("returns file-local diagnostics for every discovered source file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const report = fixture.with_lint_request(
			configuration,
			{
				"first.ts": "const first = a.b.c.d.e;\n",
				"second.ts": "const second = a.b.c.d.e;\n",
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
		);
		expect({
			first: report.report.violations.some((item) => item.file().endsWith("first.ts")),
			second: report.report.violations.some((item) => item.file().endsWith("second.ts")),
			keys: Object.keys(report.report),
		}).toEqual({ first: true, second: true, keys: ["files", "violations"] });
	});

	test("reports parse errors in incomplete Python files without crashing", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{ "invalid.py": "def broken(\n" },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.map((item) => ({ rule_id: item.rule_id(), file: item.file() }))).toContainEqual({
			rule_id: "parse-error",
			file: expect.stringMatching(/invalid\.py$/u),
		});
	});

	test("uses sibling declarations as analysis context without reporting unselected files", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"base.ts": "export class Base {}\n",
				"child.ts": "export class Child extends Base {}\n",
			},
			(production_lint_configuration, options, mode) => production_lint_configuration.lint_report(options, mode),
			["child.ts"],
		);
		expect(violations.report.violations.map((item) => item.file().endsWith("base.ts"))).not.toContain(true);
		expect(violations.report.violations.map((item) => item.message())).toContain(
			'declaration inherits from non-contract base "Base"',
		);
	});
});
