import { readFileSync } from "node:fs";
import { describe, expect, test } from "@jest/globals";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { ReadyRuleDispatchBoundaryScenario } from "tests/e2e/core/support/ready_rule_dispatch_boundary_scenario";

describe("TypeScript ready-rule dispatch boundary", () => {
	test("builds a source record without a second ready-rule AST prepass", () => {
		const scenario = new ReadyRuleDispatchBoundaryScenario();
		const setup = scenario.typescript_source();
		const context_creator = new LintProjectContextCreator(setup.context_creator_options);
		const context = context_creator.lint_context(setup.snapshot);
		const source = readFileSync("src/core/project-context/lint_project_context_creator.ts", "utf8");
		const record = context.source_record(setup.source_file);
		let reuses_source_file = false;
		if (record.source_resolver.contains_source_file(setup.source_file)) {
			reuses_source_file =
				record.source_resolver.source_file(setup.source_file) === record.typescript_ast.source_file_node();
		}

		expect({
			prepass_imported: source.includes("TypeScriptReadyRulePrepass"),
			prepass_executed: source.includes("prepass.prepare"),
			source_text: record.text,
			reuses_source_file,
		}).toEqual({
			prepass_imported: false,
			prepass_executed: false,
			source_text: "export const value = 1;\n",
			reuses_source_file: true,
		});
	});

	test("keeps multi-language source records in project order", () => {
		const scenario = new ReadyRuleDispatchBoundaryScenario();
		const setup = scenario.multi_language_sources();
		const context_creator = new LintProjectContextCreator(setup.context_creator_options);
		const context = context_creator.lint_context(setup.snapshot);
		const creator_source = readFileSync("src/core/project-context/lint_project_context_creator.ts", "utf8");
		const source_records = context.files();
		const file_order = source_records.map((record) => record.absolute_path);

		expect({
			file_order,
			prepass_imported: creator_source.includes("TypeScriptReadyRulePrepass"),
		}).toEqual({ file_order: setup.project_files, prepass_imported: false });
	});
});
