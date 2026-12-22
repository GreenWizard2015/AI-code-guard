import { describe, expect, test } from "@jest/globals";
import { LintFileName } from "src/core/context/lint_file_name";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { LintStageTimer } from "src/lint_stage_timer";
import { PythonClassDeclarationsIndex } from "src/linting/orchestration/runtime/python/class-ownership/python_class_declarations_index";
import { PythonScanner } from "src/linting/orchestration/runtime/python/python_scanner";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptAstTypeNodeAdapter } from "src/type_script_ast_type_node_adapter";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("cached Python class metadata", () => {
	test("does not add project metadata to a cached Python AST", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const source = ["class Implementation(Base):", "    pass"].join("\n");
		const ast_data = new PythonAstData({ ...test_fixture.python_ast_options(), cache_enabled: false });
		const cached_ast = ast_data.source_ast(source);
		const input: Parameters<PythonScanner["lint_python_file"]>[0] = {
			file_name: new LintFileName("implementation.py"),
			source_file: "implementation.py",
			text: source,
			project_class_names: new Set(["Base"]),
			python_class_names: new Set(["Base"]),
			project_protocol_names: new Set(["Base"]),
			project_type_names: new Set<string>(),
			project_alias_names: new Set<string>(),
			normalized_ast: cached_ast,
		};
		const scanner_path_adapter = new NodePathAdapter();
		const scanner = new PythonScanner({
			root: "",
			sources: [],
			stage_timer: new LintStageTimer(),
			syntax: new Syntax(new TypeScriptAstTypeNodeAdapter()),
			class_declarations_index: new PythonClassDeclarationsIndex(),
			import_index: new PythonImportFileIndex(scanner_path_adapter),
			path_adapter: scanner_path_adapter,
		});
		scanner.lint_python_file(input, new LintStageTimer());

		expect(cached_ast.source.classes.map(({ structure }) => structure.interfaces)).toEqual([[]]);
	});

	test("does not retain Python project metadata when rescanning a cached AST", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const source = ["class Implementation(Base):", "    pass"].join("\n");
		const ast_data = new PythonAstData({ ...test_fixture.python_ast_options(), cache_enabled: false });
		const cached_ast = ast_data.source_ast(source);
		const input: Parameters<PythonScanner["lint_python_file"]>[0] = {
			file_name: new LintFileName("implementation.py"),
			source_file: "implementation.py",
			text: source,
			project_class_names: new Set(["Base"]),
			python_class_names: new Set(["Base"]),
			project_protocol_names: new Set(["Base"]),
			project_type_names: new Set<string>(),
			project_alias_names: new Set<string>(),
			normalized_ast: cached_ast,
		};
		const scanner_path_adapter = new NodePathAdapter();
		const scanner = new PythonScanner({
			root: "",
			sources: [],
			stage_timer: new LintStageTimer(),
			syntax: new Syntax(new TypeScriptAstTypeNodeAdapter()),
			class_declarations_index: new PythonClassDeclarationsIndex(),
			import_index: new PythonImportFileIndex(scanner_path_adapter),
			path_adapter: scanner_path_adapter,
		});
		scanner.lint_python_file(input, new LintStageTimer());
		scanner.lint_python_file(
			{ ...input, project_protocol_names: new Set<string>() },
			new LintStageTimer(),
		);

		expect(cached_ast.source.classes.map(({ structure }) => structure.interfaces)).toEqual([[]]);
	});
});
