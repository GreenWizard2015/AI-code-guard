import { spawn, spawnSync } from "node:child_process";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { LintStageTimer } from "src/lint_stage_timer";
import { PythonTypeRuleCollector } from "src/linting/orchestration/runtime/python/coding_rules/collectors/python_type_rule_collector";
import { NodePathAdapter } from "src/node_path_adapter";
import { ParsedSourceFiles } from "tests/bridge/ts/core/parsed_source_files";
import { PROJECT_ROOT } from "tests/core/constants";

describe("coding-lint Python callable boundaries", () => {
	test("[local-process] requires return types on nested Python functions", () => {
		const source_files = new ParsedSourceFiles(
			{
				process_launcher: new NodePythonAstProcessLauncher(spawn, spawnSync),
				reporting_root: PROJECT_ROOT,
				node_runtime_adapter: new NodeRuntimeAdapter(),
				path_adapter: new NodePathAdapter(),
				crypto_adapter: new NodeCryptoAdapter(),
				unique_token_adapter: new NodeCryptoAdapter(),
			},
			new SourceFileMapCache(),
			new LintStageTimer(),
		);
		const input = source_files.rule_input(
			"nested-callable.py",
			[
				"def control(value: str) -> str:",
				"\treturn value",
				"",
				"def outer() -> str:",
				"\tdef candidate(value: str):",
				"\t\treturn value",
				'\treturn candidate("value")',
			].join("\n"),
		);
		const collector = new PythonTypeRuleCollector(input, new LintStageTimer());
		collector.append_type_rules();

		expect(
			input.violations.filter((item) => item.rule_id() === "explicit-return-type").map((item) => item.line()),
		).toEqual([5]);
	});

	test("[local-process] requires return types on nested async Python functions", () => {
		const source_files = new ParsedSourceFiles(
			{
				process_launcher: new NodePythonAstProcessLauncher(spawn, spawnSync),
				reporting_root: PROJECT_ROOT,
				node_runtime_adapter: new NodeRuntimeAdapter(),
				path_adapter: new NodePathAdapter(),
				crypto_adapter: new NodeCryptoAdapter(),
				unique_token_adapter: new NodeCryptoAdapter(),
			},
			new SourceFileMapCache(),
			new LintStageTimer(),
		);
		const input = source_files.rule_input(
			"nested-async-callable.py",
			["def outer() -> str:", "\tasync def candidate(value: str):", "\t\treturn value", '\treturn "value"'].join("\n"),
		);
		const collector = new PythonTypeRuleCollector(input, new LintStageTimer());
		collector.append_type_rules();

		expect(
			input.violations.filter((item) => item.rule_id() === "explicit-return-type").map((item) => item.line()),
		).toEqual([2]);
	});
});
