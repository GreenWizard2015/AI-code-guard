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

describe("Python typed callable ownership", () => {
	test("resolves methods called on temporary class instances", () => {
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
				"selector.py": ["class Selector:", "    def select(self):", '        return "selected"'].join("\n"),
				"caller.py": ["from selector import Selector", "def run():", "    return Selector().select()"].join("\n"),
				"temporary-instance-alias.py": [
					"class Reader:",
					"    def read(self):",
					"        pass",
					"",
					"reader_factory = Reader",
					"reader_factory().read()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const selector_unused_locations = violations
			.filter(
				(violation) =>
					violation.rule_id() === "unused-callable" &&
					violation.message().includes('method "Selector.select" has insufficient production usage'),
			)
			.map((violation) => `${violation.file()}:${violation.line()}`);
		const temporary_alias_locations = violations
			.filter(
				(violation) =>
					violation.rule_id() === "temporary-result-access" && violation.file() === "temporary-instance-alias.py",
			)
			.map((violation) => `${violation.file()}:${violation.line()}`);

		expect({ selector_unused_locations, temporary_alias_locations }).toEqual({
			selector_unused_locations: [],
			temporary_alias_locations: ["temporary-instance-alias.py:6"],
		});
	});

	test("does not report unused methods declared by a Python Protocol", () => {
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
				"protocols.py": [
					"from typing import Protocol",
					"",
					"class ServicePort(Protocol):",
					"    def run(self) -> None: ...",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const protocol_unused_locations = violations
			.filter((violation) => violation.rule_id() === "unused-callable" && violation.file() === "protocols.py")
			.map((violation) => `${violation.file()}:${violation.line()}`);

		expect(protocol_unused_locations).toEqual([]);
	});
});
