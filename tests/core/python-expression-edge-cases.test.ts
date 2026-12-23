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

describe("Python expression edge cases", () => {
	test("allows ordinary Python assignments", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const messages = fixture
			.with_lint_request(
				lint_configuration,
				{ "assignment.py": "value = 1\n" },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.map((violation) => violation.message());

		expect({
			assignment: messages.filter((message) => message === "avoid Python assignment expressions").length,
			ternary: messages.filter((message) => message === "avoid ternary expressions").length,
		}).toEqual({ assignment: 0, ternary: 0 });
	});

	test("reports non-primitive Python ternaries", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const messages = fixture
			.with_lint_request(
				fixture.lint_configuration(),
				{ "ternary.py": "value = make_value() if enabled else fallback\n" },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.map((violation) => violation.message());
		expect({
			has_ternary: messages.includes("avoid ternary expressions"),
			ternary_count: messages.filter((message) => message === "avoid ternary expressions").length,
			has_assignment: messages.includes("avoid Python assignment expressions"),
		}).toEqual({ has_ternary: true, ternary_count: 1, has_assignment: false });
	});

	test("reports assignment expressions inside conditions", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const messages = fixture
			.with_lint_request(
				fixture.lint_configuration(),
				{ "condition.py": "if (value := load_value()):\n    pass\n" },
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.map((violation) => violation.message());
		expect(messages.filter((message) => message === "avoid Python assignment expressions")).toHaveLength(1);
	});
});
