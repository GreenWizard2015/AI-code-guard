import { describe, expect, test } from "@jest/globals";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintReportMode } from "src/lint_execution_types";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { LintRunProjectDiagnosticsFixture } from "tests/core/lint_run_project_diagnostics_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

describe("in-memory lint project Python diagnostics", () => {
	test("reports pytest-collected Python tests under src using configured discovery patterns", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"pytest.ini": "[pytest]\ntestpaths = src\npython_files = *_spec.py\npython_classes = Region*\n",
				"src/core/region_spec.py": [
					"import unittest",
					"class RegionSpec(unittest.TestCase):",
					"    def test_north(self):",
					"        self.assertEqual('north', 'north')",
					"    def test_south(self):",
					"        self.assertEqual('south', 'south')",
				].join("\n"),
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const configuration = fixture.configuration();
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		let files: string[] = [];
		process.env[NODE_ENV_VARIABLE] = "production";
		try {
			const execution = configuration.lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "test-file-location")
				.map((item) => item.file());
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect({ files }).toEqual({ files: ["src/core/region_spec.py"] });
	});

	test("reads pytest discovery settings from the pyproject pytest section", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"pyproject.toml": [
					"[tool.pytest.ini_options]",
					'testpaths = ["src"]',
					'python_files = ["*_spec.py"]',
					'python_classes = ["Region*"]',
					"",
					"[tool.other]",
					'python_files = ["wrong_*.py"]',
				].join("\n"),
				"src/core/region_spec.py": [
					"import unittest",
					"class RegionSpec(unittest.TestCase):",
					"    def test_north(self):",
					"        self.assertEqual('north', 'north')",
				].join("\n"),
				"src/core/wrong_module.py": "def test_wrong():\n    return None\n",
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		let files: string[] = [];
		process.env[NODE_ENV_VARIABLE] = "production";
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "test-file-location")
				.map((item) => item.file());
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect(files).toEqual(["src/core/region_spec.py"]);
	});

	test("reports Python type aliases in the root Python functions file", async () => {
		const fixture = new LintRunProjectDiagnosticsFixture(
			{
				"functions.py": [
					"from typing import TypeAlias",
					"from typing_extensions import TypeAliasType",
					"Value: TypeAlias = str",
					'UserId = TypeAliasType("UserId", int)',
					"class Owner:",
					"    pass",
				].join("\n"),
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		const previous_environment = process.env[NODE_ENV_VARIABLE];
		let files = new Set<string>();
		process.env[NODE_ENV_VARIABLE] = "production";
		try {
			const execution = fixture.configuration().lint_report(fixture.options([]), LintReportMode.IN_MEMORY_PROJECT);
			files = new Set(
				execution.report.violations
					.filter((item) => item.rule_id() === "functions-file-type-declaration")
					.map((item) => item.file()),
			);
		} finally {
			await fixture.configuration().close_worker_session();
			if (previous_environment === undefined) {
				delete process.env[NODE_ENV_VARIABLE];
			} else {
				process.env[NODE_ENV_VARIABLE] = previous_environment;
			}
		}
		expect({ has_diagnostic: files.size > 0, file_names: files }).toEqual({
			has_diagnostic: true,
			file_names: new Set(["functions.py"]),
		});
	});
});
