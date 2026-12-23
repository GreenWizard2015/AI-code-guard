import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { QualityCheckDefinitions } from "test-runner/quality_check_definitions";
import { PROJECT_ROOT } from "tests/core/constants";

describe("coding lint quality checks", () => {
	test("excludes .codex Python files while retaining project and test sources", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const python_files = definitions
			.python_checks()
			.flatMap((check) => check.args.filter((argument) => argument.startsWith(`${PROJECT_ROOT}/`)))
			.filter((argument) => argument.endsWith(".py"));

		expect({
			codex_sources_excluded: python_files.every((file) => !file.includes("/.codex/")),
			project_source_included: python_files.includes(
				`${PROJECT_ROOT}/src/python-bridge/implementation/ast/python_ast_bridge.py`,
			),
			project_test_included: python_files.includes(
				`${PROJECT_ROOT}/tests/e2e/python-bridge/test_python_bridge_entrypoint.py`,
			),
		}).toEqual({
			codex_sources_excluded: true,
			project_source_included: true,
			project_test_included: true,
		});
	});

	test("checks all project Python sources with Mypy", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.python_checks();
		const mypy = checks.find((check) => check.label === "Python type checking");
		let command = "";
		let python_files: string[] = [];
		if (mypy !== undefined) {
			command = mypy.command;
			python_files = mypy.args.filter((file) => file.endsWith(".py"));
		}
		const source_directory = join("src", "python-bridge");
		expect({
			mypy_found: mypy !== undefined,
			command,
			project_files_present: python_files.length > 0,
			performance_cli_included: python_files.some((file) => file.endsWith(join("performance", "cli.py"))),
			bridge_e2e_included: python_files.some((file) =>
				file.endsWith(join("tests", "e2e", "python-bridge", "test_python_bridge_entrypoint.py")),
			),
			python_bridge_source_included: python_files.some((file) => file.includes(source_directory)),
		}).toEqual({
			mypy_found: true,
			command: "python3",
			project_files_present: true,
			performance_cli_included: true,
			bridge_e2e_included: true,
			python_bridge_source_included: true,
		});
	});

	test("enables strict Mypy unreachable diagnostics", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.python_checks();
		const mypy = checks.find((check) => check.label === "Python type checking");
		assert.ok(mypy);
		expect({
			command: mypy.command,
			strict: mypy.args.includes("--strict"),
			extra_checks: mypy.args.includes("--extra-checks"),
			unreachable: mypy.args.includes("--warn-unreachable"),
			package_bases: mypy.args.includes("--explicit-package-bases"),
			imports_not_skipped: !mypy.args.includes("--follow-imports=skip"),
			missing_imports_not_ignored: !mypy.args.includes("--ignore-missing-imports"),
		}).toEqual({
			command: "python3",
			strict: true,
			extra_checks: true,
			unreachable: true,
			package_bases: true,
			imports_not_skipped: true,
			missing_imports_not_ignored: true,
		});
	});

	test("disables review options for Mypy", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const mypy = definitions.python_checks().find((check) => check.label === "Python type checking");
		assert.ok(mypy);
		expect({
			supports_review_options: mypy.supports_review_options,
			supports_review_agent: mypy.supports_review_agent,
		}).toEqual({ supports_review_options: false, supports_review_agent: false });
	});

	test("runs every Ruff rule against all project Python files", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.python_checks();
		const ruff_checks = checks.filter((check) => check.label === "Ruff Python linting");
		const ruff_arguments = ruff_checks.flatMap((check) => check.args);
		const ignored_rule_index = ruff_arguments.indexOf("--ignore");
		const ignored_rules = ruff_arguments.slice(ignored_rule_index + 1, ignored_rule_index + 2).join();
		const conflicting_rule_ids = ["PLR0911", "PLR5501", "TC006", "SIM108"];
		const private_member_ignore = ruff_arguments.indexOf("tests/**/*.py:SLF001");
		const files = ruff_arguments.filter((argument) => argument.startsWith(`${PROJECT_ROOT}/`));

		expect({
			labels: ruff_checks.map((check) => check.label),
			commands: ruff_checks.map((check) => check.command),
			rules: {
				isolated: ruff_arguments.includes("--isolated"),
				all: ruff_arguments.includes("ALL"),
				arguments: ruff_arguments.includes("ARG"),
				conflicting_rules: conflicting_rule_ids.every((rule_id) => ignored_rules.includes(rule_id)),
				test_private_access_ignore: private_member_ignore > 0,
			},
			all_paths_are_absolute: files.every((file) => file.startsWith(`${PROJECT_ROOT}/`)),
			ignored_files_excluded: files.every((file) => !file.includes("/.ai-code-guard/")),
			checks_performance_sources: files.some((file) => file.endsWith("/performance/cli.py")),
			checks_python_tests: files.some((file) =>
				file.endsWith("/tests/e2e/python-bridge/test_python_bridge_entrypoint.py"),
			),
			supports_review_options: ruff_checks.map((check) => check.supports_review_options),
		}).toEqual({
			labels: ["Ruff Python linting"],
			commands: ["python3"],
			rules: {
				isolated: true,
				all: true,
				arguments: true,
				conflicting_rules: true,
				test_private_access_ignore: true,
			},
			all_paths_are_absolute: true,
			ignored_files_excluded: true,
			checks_performance_sources: true,
			checks_python_tests: true,
			supports_review_options: [false],
		});
	});
});
