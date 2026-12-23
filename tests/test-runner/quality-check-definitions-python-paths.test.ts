import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import assert from "node:assert/strict";
import { delimiter, join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { MYPYPATH_VARIABLE } from "test-runner/constants";
import { QualityCheckDefinitions } from "test-runner/quality_check_definitions";
import { PROJECT_ROOT } from "tests/core/constants";

describe("Python quality check paths", () => {
	test("formats every project Python source with the shared line width", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.python_checks();
		const black = checks.find((check) => check.label === "Python formatting");
		assert.ok(black);

		expect({
			command: black.command,
			line_width: black.args.slice(2, 4),
			all_paths_absolute: black.args.slice(4).every((file) => file.startsWith(`${PROJECT_ROOT}/`)),
			includes_performance: black.args.includes(`${PROJECT_ROOT}/performance/cli.py`),
		}).toEqual({
			command: "python3",
			line_width: ["--line-length", "120"],
			all_paths_absolute: true,
			includes_performance: true,
		});
	});

	test("checks nested Python files with project-root paths", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const checks = definitions.python_checks();
		const pyflakes = checks.find((check) => check.label === "Python unused imports and names");
		const vulture = checks.find((check) => check.label === "Python unused functions and classes");
		assert.ok(pyflakes);
		assert.ok(vulture);

		expect({
			pyflakes_paths: pyflakes.args.slice(2).every((file) => file.startsWith(`${PROJECT_ROOT}/`)),
			pyflakes_nested_file: pyflakes.args.includes(
				`${PROJECT_ROOT}/src/python-bridge/implementation/ast/python_ast_bridge.py`,
			),
			pyflakes_checks_performance: pyflakes.args.includes(`${PROJECT_ROOT}/performance/cli.py`),
			pyflakes_checks_tests: pyflakes.args.includes(
				`${PROJECT_ROOT}/tests/e2e/python-bridge/test_python_bridge_entrypoint.py`,
			),
			vulture_checks_tests: vulture.args.includes(
				`${PROJECT_ROOT}/tests/e2e/python-bridge/test_python_bridge_entrypoint.py`,
			),
		}).toEqual({
			pyflakes_paths: true,
			pyflakes_nested_file: true,
			pyflakes_checks_performance: true,
			pyflakes_checks_tests: true,
			vulture_checks_tests: true,
		});
	});

	test("passes project and test support roots to all-project Python type checking", () => {
		const definitions = new QualityCheckDefinitions(
			PROJECT_ROOT,
			new SourceText(),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		const mypy = definitions.python_checks().find((check) => check.label === "Python type checking");
		assert.ok(mypy);
		const configured_mypy_paths = process.env[MYPYPATH_VARIABLE];
		let inherited_mypy_paths: string[] = [];
		if (configured_mypy_paths !== undefined) {
			inherited_mypy_paths = configured_mypy_paths.split(delimiter).filter(Boolean);
		}
		const expected_mypy_path_parts = [
			...inherited_mypy_paths,
			join(PROJECT_ROOT, "src/python-bridge"),
			join(PROJECT_ROOT, "tests/python-bridge"),
		];
		const expected_mypy_path = expected_mypy_path_parts.join(delimiter);

		expect(mypy.environment[MYPYPATH_VARIABLE]).toBe(expected_mypy_path);
	});
});
