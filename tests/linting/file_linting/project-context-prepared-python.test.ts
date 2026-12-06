import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import { TypeScriptModuleExportsContext } from "src/module-resolution/exports/type_script_module_exports_context";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ProjectContextPreparedPythonScenario } from "tests/linting/file_linting/project_context_prepared_python_scenario";

describe("project context prepared Python AST", () => {
	const scenario = new ProjectContextPreparedPythonScenario();

	test("uses the prepared Python AST without reparsing source text", () => {
		const prepared_ast = scenario.ast([{ line: 0, kind: "python-elif", name: "" }]);
		const { source_record, source_ast, source_io } = scenario.inputs(prepared_ast);
		const module_exports_context = new TypeScriptModuleExportsContext(
			process.cwd(),
			source_record.source_resolver,
			false,
			source_io,
		);
		const module_exports = module_exports_context.module_exports();
		const runtime = new TypeScriptSourceRuleRuntime(source_record, EMPTY_PROJECT_NAMES, module_exports, [
			source_record,
		]);
		const linter = new CodingRuleLinter(runtime, process.cwd(), new SourceText(), EMPTY_PROJECT_NAMES);
		const violations = linter.lint_python(source_ast, new LintStageTimer());

		expect(violations.map((violation) => [violation.line(), violation.rule_id()])).toEqual([[1, "python-elif"]]);
	});

	test("does not reparse invalid Python source when the prepared AST has no coding issues", () => {
		const prepared_ast = scenario.ast([]);
		const { source_record, source_ast, source_io } = scenario.inputs(prepared_ast);
		const module_exports_context = new TypeScriptModuleExportsContext(
			process.cwd(),
			source_record.source_resolver,
			false,
			source_io,
		);
		const module_exports = module_exports_context.module_exports();
		const runtime = new TypeScriptSourceRuleRuntime(source_record, EMPTY_PROJECT_NAMES, module_exports, [
			source_record,
		]);
		const linter = new CodingRuleLinter(runtime, process.cwd(), new SourceText(), EMPTY_PROJECT_NAMES);
		const violations = linter.lint_python(source_ast, new LintStageTimer());

		expect(violations).toEqual([]);
	});
});
