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

describe("TypeScript module declaration naming", () => {
	test.each([
		{ declaration: "using", expected_rule: "typescript-module-variable" },
		{ declaration: "await using", expected_rule: "typescript-module-constant-case" },
	])("applies naming to module-level $declaration declarations", ({ declaration, expected_rule }) => {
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
			reporting_root: process.cwd(),
		});
		const violations = fixture.with_lint_request(
			configuration,
			{
				"src/resource.ts": ["export {};", `${declaration} invalid_resource = acquire();`].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(
					{ ...options, source_filters: { ...options.source_filters, apply_source_filters: true } },
					mode,
				).report.violations,
		);
		const naming_rule_ids = violations
			.filter(
				(item) =>
					item.file() === "src/resource.ts" &&
					(item.rule_id() === "typescript-module-variable" || item.rule_id() === "typescript-module-constant-case"),
			)
			.map((item) => item.rule_id());

		expect(naming_rule_ids).toEqual([expected_rule]);
	});

	test("ignores local resource declarations", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"src/resource.ts": [
					"export {};",
					"function release_resource() {",
					"using local_resource = acquire();",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(
					{ ...options, source_filters: { ...options.source_filters, apply_source_filters: true } },
					mode,
				).report.violations,
		);
		const naming_rule_ids = violations
			.filter(
				(item) =>
					item.file() === "src/resource.ts" &&
					(item.rule_id() === "typescript-module-variable" || item.rule_id() === "typescript-module-constant-case"),
			)
			.map((item) => item.rule_id());

		expect(naming_rule_ids).toEqual([]);
	});
});
