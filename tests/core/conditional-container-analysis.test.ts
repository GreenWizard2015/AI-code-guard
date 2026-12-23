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

describe("conditional expression containers", () => {
	test("reports logical execution inside arrays, objects, spreads, and call inputs", () => {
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
				"array-conditional.ts": "const [candidate] = [ready && load()];",
				"object-conditional.ts": "const { candidate } = { candidate: ready && load() };",
				"nested-conditional.ts": "const { candidate } = { candidate: [ready && load()] };",
				"spread-conditional.ts": "const { candidate } = { ...{ candidate: ready && load() } };",
				"call-conditional.ts": "const candidate = identity(ready && load());",
				"element-conditional.ts": "const candidate = values[ready && load()];",
				"property-conditional.ts": "const candidate = service.value && load();",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "conditional-execution");
		expect({ count: findings.length, files: Object.fromEntries(findings.map((item) => [item.file(), true])) }).toEqual({
			count: 7,
			files: {
				"array-conditional.ts": true,
				"call-conditional.ts": true,
				"element-conditional.ts": true,
				"nested-conditional.ts": true,
				"object-conditional.ts": true,
				"property-conditional.ts": true,
				"spread-conditional.ts": true,
			},
		});
	});

	test("reports parenthesized, asserted, and interpolated conditional expressions", () => {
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
				"parenthesized-conditional.ts": "const [candidate] = [(ready && load())];",
				"non-null-conditional.ts": "const candidate = (ready && load())!;",
				"non-null-call-conditional.ts": "report((ready && load())!);",
				"satisfies-conditional.ts": "const candidate = (ready && load()) satisfies string | false;",
				"template-conditional.ts": "const candidate = `${ready && load()}`;",
				"tagged-template-conditional.ts": "const candidate = String.raw`${ready && load()}`;",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "conditional-execution");
		expect(findings).toHaveLength(6);
	});
});
