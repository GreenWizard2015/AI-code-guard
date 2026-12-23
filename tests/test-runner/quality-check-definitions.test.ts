import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { QualityCheckDefinitions } from "test-runner/quality_check_definitions";
import { PROJECT_ROOT } from "tests/core/constants";

describe("repository quality checks", () => {
	test("uses the project root for the lint command", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const lint = definitions.repository_checks().find((check) => check.label === "Coding lint");
		assert.ok(lint);
		expect(lint.args.slice(0, 2)).toEqual(["--dir", PROJECT_ROOT]);
		expect({
			args: lint.args.join("\n"),
			supports_review_options: lint.supports_review_options,
			supports_review_agent: lint.supports_review_agent,
		}).toEqual({
			args: `--dir\n${PROJECT_ROOT}\nlint\n--\n--ignore-dir\n.codex`,
			supports_review_options: true,
			supports_review_agent: true,
		});
	});

	test("validates rule documentation immediately after coding lint", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.repository_checks();
		const lint_index = checks.findIndex((check) => check.label === "Coding lint");
		const documentation_check = checks[lint_index + 1];
		assert.ok(documentation_check);
		expect({
			label: documentation_check.label,
			command: documentation_check.command,
			args: documentation_check.args.join("\n"),
			environment: documentation_check.environment,
			supports_review_options: documentation_check.supports_review_options,
			supports_review_agent: documentation_check.supports_review_agent,
		}).toEqual({
			label: "Rule documentation validation",
			command: "pnpm",
			args: `--dir\n${PROJECT_ROOT}\nvalidate:rule-docs`,
			environment: process.env,
			supports_review_options: false,
			supports_review_agent: false,
		});
	});
});
