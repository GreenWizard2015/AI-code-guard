import { resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintReportMode } from "src/lint_execution_types";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { LintConfigurationProjectPolicyFixture } from "tests/core/lint_configuration_project_policy_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

describe("in-memory lint project policy", () => {
	test("omits configured entry classes from unused-symbol diagnostics", async () => {
		const scenario = new LintConfigurationProjectPolicyFixture(
			{ "bootstrap.ts": "export class Bootstrap {}\n" },
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
			["bootstrap.ts"],
		);
		let unused_class_count = 0;
		try {
			const execution = LintRunConfiguration.prototype.lint_report.call(
				scenario.configuration(),
				scenario.options(),
				LintReportMode.IN_MEMORY_PROJECT,
			);
			unused_class_count = execution.report.violations.filter((item) => item.rule_id() === "unused-class").length;
		} finally {
			await scenario.close();
		}
		expect({ files: unused_class_count }).toEqual({ files: 0 });
	});

	test.each([
		{ scenario: "without entry files", entry_files: [], expected_files: ["src/feature.ts"] },
		{ scenario: "with a configured entry", entry_files: ["src/feature.ts"], expected_files: [] },
	])("reports unused files $scenario", async ({ entry_files, expected_files }) => {
		const scenario = new LintConfigurationProjectPolicyFixture(
			{ "src/feature.ts": "export const feature = 1;\n" },
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
			entry_files,
		);
		let files: string[] = [];
		try {
			const execution = LintRunConfiguration.prototype.lint_report.call(
				scenario.configuration(),
				scenario.options(),
				LintReportMode.PROJECT,
			);
			files = execution.report.violations.filter((item) => item.rule_id() === "unused-file").map((item) => item.file());
		} finally {
			await scenario.close();
		}
		expect(files).toEqual(expected_files);
	});

	test("keeps project inventory stable when files are ignored", async () => {
		const scenario = new LintConfigurationProjectPolicyFixture(
			{
				"src/a.ts": "export class A {}\n",
				"src/b.ts": "export class B {}\n",
				"src/c.ts": "export class C {}\n",
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		let inventory_is_stable = false;
		let ignored_file_is_absent = false;
		try {
			const options = scenario.options();
			const ignored_files = [resolve(scenario.project().root, "src/c.ts")];
			const changed_options = { ...options, inputs: { ...options.inputs, ignored_files } };
			const report = LintRunConfiguration.prototype.lint_report.call(
				scenario.configuration(),
				changed_options,
				LintReportMode.PROJECT,
			);
			inventory_is_stable = changed_options.inputs.files === options.inputs.files;
			ignored_file_is_absent = report.report.violations.every((item) => item.file() !== "src/c.ts");
		} finally {
			await scenario.close();
		}
		expect({ inventory_is_stable, ignored_file_is_absent }).toEqual({
			inventory_is_stable: true,
			ignored_file_is_absent: true,
		});
	});

	test.each([
		{ report_mode: LintReportMode.PROJECT, scenario: "from the project cache" },
		{ report_mode: LintReportMode.IN_MEMORY_PROJECT, scenario: "in memory" },
	])("recomputes directory diagnostics when ignored files change $scenario", async ({ report_mode }) => {
		const scenario = new LintConfigurationProjectPolicyFixture(
			{
				"src/a.ts": "export class A {}\n",
				"src/b.ts": "export class B {}\n",
				"src/c.ts": "export class C {}\n",
			},
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		let before_paths: string[] = [];
		let after_paths: string[] = [];
		try {
			const configuration = scenario.configuration();
			const options = scenario.options();
			const before = LintRunConfiguration.prototype.lint_report.call(configuration, options, LintReportMode.PROJECT)
				.report.violations;
			const ignored_files = [resolve(scenario.project().root, "src/c.ts")];
			const changed_options = { ...options, inputs: { ...options.inputs, ignored_files } };
			const after = LintRunConfiguration.prototype.lint_report.call(configuration, changed_options, report_mode).report
				.violations;
			before_paths = before.filter((item) => item.rule_id() === "directory-class-min-size").map((item) => item.file());
			after_paths = after.filter((item) => item.rule_id() === "directory-class-min-size").map((item) => item.file());
		} finally {
			await scenario.close();
		}
		expect({ before_paths, after_paths }).toEqual({ before_paths: [], after_paths: ["src"] });
	});

	test("reports an ignored state directory from cached ignore configuration", async () => {
		const scenario = new LintConfigurationProjectPolicyFixture(
			{ ".gitignore": ".ai-code-guard/\n", "src/a.ts": "export class A {}\n" },
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new ProjectContextAdapterAssembly(),
		);
		let files: string[] = [];
		try {
			const execution = LintRunConfiguration.prototype.lint_report.call(
				scenario.configuration(),
				scenario.options(),
				LintReportMode.PROJECT,
			);
			files = execution.report.violations
				.filter((item) => item.rule_id() === "ai-code-guard-directory-ignored")
				.map((item) => item.file());
		} finally {
			await scenario.close();
		}
		expect(files).toEqual([]);
	});

	test("invalidates file diagnostics when cached ignore configuration text changes", async () => {
		const file_io = new InMemoryFileIO();
		const observed_diagnostics: { file: string; rule_id: string; scope: string }[][] = [];
		for (const ignore_text of [".ai-code-guard/\n", ""]) {
			const scenario = new LintConfigurationProjectPolicyFixture(
				{ ".gitignore": ignore_text, "src/a.ts": "export class A {}\n" },
				file_io,
				new TypeScriptSourceFileCache(),
				new ProjectContextAdapterAssembly(),
			);
			try {
				const execution = LintRunConfiguration.prototype.lint_report.call(
					scenario.configuration(),
					scenario.options(),
					LintReportMode.PROJECT,
				);
				const diagnostics = execution.report.violations.filter(
					(item) => item.rule_id() === "ai-code-guard-directory-ignored",
				);
				observed_diagnostics.push(
					diagnostics.map((item) => ({
						file: item.file(),
						rule_id: item.rule_id(),
						scope: item.scope_category(),
					})),
				);
			} finally {
				await scenario.close();
			}
		}
		expect(observed_diagnostics).toEqual([
			[],
			[
				{
					file: ".ai-code-guard",
					rule_id: "ai-code-guard-directory-ignored",
					scope: "project",
				},
			],
		]);
	});
});
