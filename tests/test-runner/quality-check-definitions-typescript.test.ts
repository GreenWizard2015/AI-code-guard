import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { strict as assert } from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { QualityCheckDefinitions } from "test-runner/quality_check_definitions";
import { PROJECT_ROOT } from "tests/core/constants";

describe("TypeScript quality checks", () => {
	test("runs all Biome rules including nursery across TypeScript sources and tests", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const check = definitions.type_script_checks().find((item) => item.label === "TypeScript linting");
		assert.ok(check);

		expect({
			command: check.command,
			lint_command: check.args.slice(2, 8).join("\n"),
			paths: check.args.slice(8).join("\n"),
		}).toEqual({
			command: "pnpm",
			lint_command: `exec\nbiome\nlint\n--reporter=summary\n--max-diagnostics=none\n${PROJECT_ROOT}/documentation_validation`,
			paths: `${PROJECT_ROOT}/test-runner\n${PROJECT_ROOT}/src\n${PROJECT_ROOT}/tests`,
		});
	});

	test("automatically sorts TypeScript imports without running other Biome checks", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const check = definitions.type_script_checks().find((item) => item.label === "TypeScript import sorting");
		assert.ok(check);

		expect({
			command: check.command,
			arguments: check.args.join("\n"),
		}).toEqual({
			command: "pnpm",
			arguments: `--dir\n${PROJECT_ROOT}\nexec\nbiome\ncheck\n--write\n--organize-imports-enabled=true\n--formatter-enabled=false\n--linter-enabled=false\n${PROJECT_ROOT}/documentation_validation\n${PROJECT_ROOT}/test-runner\n${PROJECT_ROOT}/src\n${PROJECT_ROOT}/tests`,
		});
	});

	test("formats all TypeScript source and test directories", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const formatting = definitions.type_script_checks().find((check) => check.label === "TypeScript formatting");
		assert.ok(formatting);

		expect(formatting.args.join("\n")).toBe(
			`--dir\n${PROJECT_ROOT}\nexec\nbiome\nformat\n--write\n${PROJECT_ROOT}/documentation_validation\n${PROJECT_ROOT}/test-runner\n${PROJECT_ROOT}/src\n${PROJECT_ROOT}/tests`,
		);
	});
});
