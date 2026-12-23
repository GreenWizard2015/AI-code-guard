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

describe("adapter dependency field count", () => {
	test("allows aggregate aliases composed only from named adapter protocols", () => {
		const protocol_names = [
			"One",
			"Two",
			"Three",
			"Four",
			"Five",
			"Six",
			"Seven",
			"Eight",
			"Nine",
			"Ten",
			"Eleven",
			"Twelve",
		];
		const protocol_declarations = protocol_names.map((name) => `interface ${name}AdapterProtocol { run(): void; }`);
		const properties = protocol_names.map((name, index) => `readonly dependency_${index}: ${name}AdapterProtocol;`);
		protocol_declarations.push("export type ModuleAdapterDependencies = {", ...properties, "};");
		const source_text = protocol_declarations.join("\n");
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapter_fixture.adapters().typescript_ast_adapters.typescript),
				project_context_adapters: adapter_fixture.adapters(),
				reporting_root: PROJECT_ROOT,
			}),
			{ "adapter-dependencies.ts": source_text },
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const field_count = violations.filter(
			(violation) => violation.file() === "adapter-dependencies.ts" && violation.rule_id() === "type-field-count",
		);
		expect(field_count).toHaveLength(0);
	});

	test("continues reporting large project data aliases", () => {
		const property_lines = Array.from({ length: 12 }, (_, index) => `readonly field_${index}: string;`);
		const source_lines = ["export type ProjectData = {", ...property_lines, "};"];
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(adapter_fixture.adapters().typescript_ast_adapters.typescript),
				project_context_adapters: adapter_fixture.adapters(),
				reporting_root: PROJECT_ROOT,
			}),
			{ "project-data.ts": source_lines.join("\n") },
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const field_count = violations.filter(
			(violation) => violation.file() === "project-data.ts" && violation.rule_id() === "type-field-count",
		);
		expect(field_count).toHaveLength(1);
	});
});
