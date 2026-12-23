import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/rules/support/non_english_source_text_rules";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import "src/rules/directory_rules";
import { join } from "node:path";
import { AstModel } from "src/core/ast_model";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { DirectoryFileSet } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { DirectoryFileRules } from "src/rules/directory_file_rules";
import { DirectoryRules } from "src/rules/directory_rules";
import { DirectoryFileCatalog } from "src/rules/support/directory_structure/directory_file_catalog";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("coding-lint directory rules", () => {
	test("allows empty directories and ignores __init__.py", () => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const directory_rules = new DirectoryRules(
			new InMemoryFileIO(),
			new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			new NodePlatformAdapter(),
		);
		const init_file = join(root, "pkg/__init__.py");
		const empty_files: DirectoryFileSet = { virtual_project: true, files: [] };
		const init_files: DirectoryFileSet = { virtual_project: true, files: [init_file] };
		const violations = {
			empty: directory_rules.collect_directory_violations([], root, new Map(), new Map(), empty_files),
			init: directory_rules.collect_directory_violations([init_file], root, new Map(), new Map(), init_files),
		};
		expect(violations.empty).toEqual([]);
		expect(violations.init).toEqual([]);
	});

	test("recognizes nested virtual directories whose names begin with two dots", () => {
		const root = "/virtual/directory-project";
		const nested_file = join(root, "..generated/child.ts");
		const catalog = new DirectoryFileCatalog(
			{ virtual_project: true, files: [nested_file] },
			new InMemoryFileIO(),
			new NodePathAdapter(),
		);

		expect(catalog.child_directory_files(root)).toBe(true);
	});

	test.each([
		{ file_count: 2, violation_count: 1, expected_rule: "directory-min-size" },
		{ file_count: 3, violation_count: 0, expected_rule: "" },
		{ file_count: 40, violation_count: 0, expected_rule: "" },
		{ file_count: 41, violation_count: 1, expected_rule: "directory-max-size" },
	])("checks the leaf-directory size at $file_count files", ({ file_count, violation_count, expected_rule }) => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const directory_rules = new DirectoryRules(
			new InMemoryFileIO(),
			new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			new NodePlatformAdapter(),
		);
		const directory = join(root, `pkg-${file_count}`);
		const paths = Array.from({ length: file_count }, (_, index) => join(directory, `${index}.ts`));
		const directory_files: DirectoryFileSet = { virtual_project: true, files: paths };
		const violations = directory_rules.collect_directory_violations(paths, root, new Map(), new Map(), directory_files);
		const expected_rule_reported = violations.some((item) => item.rule_id() === expected_rule);

		expect({
			violation_count: violations.length,
			expected_rule_reported,
		}).toEqual({
			violation_count,
			expected_rule_reported: expected_rule.length > 0,
		});
	});

	test("does not apply production directory-size limits to test folders", () => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const directory_rules = new DirectoryRules(
			new InMemoryFileIO(),
			new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			new NodePlatformAdapter(),
		);
		const file = join(root, "tests/one.test.ts");
		const files: DirectoryFileSet = { virtual_project: true, files: [file] };
		const violations = directory_rules.collect_directory_violations([file], root, new Map(), new Map(), files);

		expect(violations).toEqual([]);
	});

	test.each([
		["Python", "src/orders/order.py", "src/orders/test_order.py"],
		["TypeScript", "src/orders/order.ts", "src/orders/order.test.ts"],
	])("reports a test and production mix in one %s source directory", (_language, production_path, test_path) => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const directory_rules = new DirectoryRules(
			new InMemoryFileIO(),
			new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			new NodePlatformAdapter(),
		);
		const files = [join(root, production_path), join(root, test_path)];
		const directory_files: DirectoryFileSet = { virtual_project: true, files };
		const violations = directory_rules.collect_directory_violations(files, root, new Map(), new Map(), directory_files);
		const mix_violations = violations.filter((item) => item.rule_id() === "test-production-directory-mix");

		expect(mix_violations.map((item) => [item.file(), item.message()])).toEqual([
			["src/orders", "directory mixes test files (1) with production files (1)"],
		]);
	});

	test.each([
		["Python", "src/orders/order.py", "tests/orders/test_order.py"],
		["TypeScript", "src/orders/order.ts", "tests/orders/order.test.ts"],
	])("allows %s tests in a separate directory", (_language, production_path, test_path) => {
		const root = "/virtual/directory-project";
		const path_adapter = new NodePathAdapter();
		const directory_rules = new DirectoryRules(
			new InMemoryFileIO(),
			new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			new NodePlatformAdapter(),
		);
		const files = [join(root, production_path), join(root, test_path)];
		const directory_files: DirectoryFileSet = { virtual_project: true, files };
		const violations = directory_rules.collect_directory_violations(files, root, new Map(), new Map(), directory_files);

		expect(violations.map((item) => item.rule_id())).not.toContain("test-production-directory-mix");
	});

	test("applies the file-size limit to a class-named module", () => {
		const root = "/virtual/directory-project";
		const file = join(root, "path_python_bridge_file_io.ts");
		const text = "export class PathPythonBridgeFileIO { public file_present(): boolean { return true; } }\n";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = new TypeScriptAstFile(file, text, ast_file_fixture.options(file, text));
		const normalized_ast = ast_file.normalized();
		const violations: ViolationContract[] = [];

		const path_adapter = new NodePathAdapter();
		const file_rules = new DirectoryFileRules(
			path_adapter,
			new ModuleDeclarationsRule(
				MODULE_DECLARATION_FILES,
				MODULE_CONSTANT_FILES,
				MODULE_TYPE_FILES,
				MODULE_PROTOCOL_FILES,
				path_adapter,
			),
		);
		file_rules.append_file_violations(
			{
				violations,
				file,
				text,
				classes: normalized_ast.source.classes,
				docstring_spans: normalized_ast.module_declarations.docstring_spans,
				normalized_ast,
				unique_code_category: false,
			},
			new LintStageTimer(),
		);

		expect(violations.map((item) => item.rule_id())).toContain("file-min-size");
	});

	test("allows a minimal pytest plugin entrypoint", () => {
		const root = "/virtual/directory-project";
		const file = join(root, "tests/conftest.py");
		const text = 'pytest_plugins = ("support.server_fixtures",)';
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const violations: ViolationContract[] = [];
		const path_adapter = new NodePathAdapter();
		const file_rules = new DirectoryFileRules(
			path_adapter,
			new ModuleDeclarationsRule(
				MODULE_DECLARATION_FILES,
				MODULE_CONSTANT_FILES,
				MODULE_TYPE_FILES,
				MODULE_PROTOCOL_FILES,
				path_adapter,
			),
		);

		file_rules.append_file_violations(
			{
				violations,
				file,
				text,
				classes: [],
				docstring_spans: [],
				normalized_ast,
				unique_code_category: false,
			},
			new LintStageTimer(),
		);

		expect(violations.map((item) => item.rule_id())).not.toContain("file-min-size");
	});
});
