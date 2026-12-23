import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { join } from "node:path";
import { AstModel } from "src/core/ast_model";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { DirectoryFileRules } from "src/rules/directory_file_rules";
import { DirectoryFacadeRules } from "src/rules/support/directory_structure/directory_facade_rules";
import { DirectorySourceStructure } from "src/rules/support/directory_structure/directory_source_structure";
import { DirectoryStructureRules } from "src/rules/support/directory_structure/directory_structure_rules";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

import { describe, expect, test } from "@jest/globals";

describe("directory size lint rules", () => {
	test.each([
		"tests/large_test.py",
		"src/__init__.py",
		"src/constants.ts",
		"src/constants.py",
		"src/types.ts",
		"src/types.py",
		"src/types.d.ts",
		"src/protocols.ts",
		"src/protocols.py",
		"src/cli.ts",
	])("applies the raw maximum file size to %s", (file) => {
		const violations: ViolationContract[] = [];
		const ast_model = new AstModel("typescript");
		const normalized_ast = ast_model.empty_ast_file();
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
		const source_line = file.endsWith(".py") ? "value = 1" : "export const value = 1;";
		const source = Array.from({ length: 501 }, () => source_line).join("\n");
		file_rules.append_file_violations(
			{
				violations,
				file,
				text: source,
				classes: [],
				docstring_spans: [],
				normalized_ast,
				unique_code_category: false,
			},
			new LintStageTimer(),
		);

		expect(violations).toHaveLength(1);
		expect(
			violations.map((violation) => ({
				file: violation.file(),
				message: violation.message(),
				rule_id: violation.rule_id(),
				scope_category: violation.scope_category(),
			})),
		).toEqual([
			expect.objectContaining({
				file,
				message: "file is too large (found 501 raw lines)",
				rule_id: "file-max-size",
				scope_category: "folder",
			}),
		]);
	});

	test("applies the same minimum size to declaration files and test files", () => {
		const violations: ViolationContract[] = [];
		const ast_model = new AstModel("typescript");
		const normalized_ast = ast_model.empty_ast_file();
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
		for (const file of [
			"tests/small.test.ts",
			"src/__init__.py",
			"src/constants.ts",
			"src/constants.py",
			"src/types.ts",
			"src/types.py",
			"src/types.d.ts",
			"src/protocols.ts",
			"src/protocols.py",
			"src/cli.ts",
		]) {
			file_rules.append_file_violations(
				{
					violations,
					file,
					text: file.endsWith(".py") ? "value = 1" : "export const value = 1;",
					classes: [],
					docstring_spans: [],
					normalized_ast,
					unique_code_category: false,
				},
				new LintStageTimer(),
			);
		}

		const small_files = violations.filter((item) => item.rule_id() === "file-min-size").map((item) => item.file());
		expect({ count: small_files.length, files: small_files.join("\n") }).toEqual({
			count: 10,
			files:
				"tests/small.test.ts\nsrc/__init__.py\nsrc/constants.ts\nsrc/constants.py\nsrc/types.ts\nsrc/types.py\nsrc/types.d.ts\nsrc/protocols.ts\nsrc/protocols.py\nsrc/cli.ts",
		});
	});

	test("allows ten source subdirectories", () => {
		const root = "/virtual/directory-size-project";
		const source_paths = Array.from({ length: 10 }, (_, index) => join(root, `source/feature-${index}/module.ts`));
		const path_adapter = new NodePathAdapter();
		const module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			path_adapter,
		);
		const source_structure = new DirectorySourceStructure(path_adapter);
		const directory_rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: source_paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(path_adapter),
			source_structure,
			path_adapter,
		});
		const violations: ViolationContract[] = [];
		directory_rules.append_directory_violations(violations, source_paths, root, new Map(), new Map());

		expect(violations.filter((item) => item.rule_id() === "directory-max-source-subdirectories")).toEqual([]);
	});

	test("reports an eleventh source subdirectory at their parent", () => {
		const root = "/virtual/directory-size-project";
		const source_paths = Array.from({ length: 10 }, (_, index) => join(root, `source/feature-${index}/module.ts`));
		const expanded_paths = [...source_paths, join(root, "source/python-feature/module.py")];
		const path_adapter = new NodePathAdapter();
		const module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			path_adapter,
		);
		const source_structure = new DirectorySourceStructure(path_adapter);
		const directory_rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: expanded_paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(path_adapter),
			source_structure,
			path_adapter,
		});
		const violations: ViolationContract[] = [];
		directory_rules.append_directory_violations(violations, expanded_paths, root, new Map(), new Map());
		const max_source_directory_violations = violations.filter(
			(item) => item.rule_id() === "directory-max-source-subdirectories",
		);

		expect(
			max_source_directory_violations.map((violation) => ({
				file: violation.file(),
				message: violation.message(),
				rule_id: violation.rule_id(),
			})),
		).toEqual([
			{
				file: "source",
				message: "directory contains too many source subdirectories (found 11)",
				rule_id: "directory-max-source-subdirectories",
			},
		]);
	});

	test("counts only subdirectories containing production source files", () => {
		const root = "/virtual/directory-size-project";
		const source_paths = [
			...Array.from({ length: 10 }, (_, index) => join(root, `source/feature-${index}/module.ts`)),
			join(root, "source/tests/test_helper.py"),
		];
		const directory_rules_path_adapter = new NodePathAdapter();
		const directory_rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			directory_rules_path_adapter,
		);
		const directory_rules_source_structure = new DirectorySourceStructure(directory_rules_path_adapter);
		const directory_rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: source_paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: directory_rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(directory_rules_path_adapter),
			source_structure: directory_rules_source_structure,
			path_adapter: directory_rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		directory_rules.append_directory_violations(violations, source_paths, root, new Map(), new Map());

		expect(violations.filter((item) => item.rule_id() === "directory-max-source-subdirectories")).toEqual([]);
	});

	test("allows only re-exports in facade-only directories", () => {
		const facade_rules = new DirectoryFacadeRules(new NodePathAdapter());
		const ast_model = new AstModel("typescript");
		const empty_ast = ast_model.empty_ast_file();
		const declaration_ast = {
			...empty_ast,
			module_declarations: {
				...empty_ast.module_declarations,
				module_constant_spans: [{ start_line: 0, start_column: 0, end_line: 0, end_column: 1 }],
			},
		};
		const violations = facade_rules.facade_violations(
			"/project",
			["/project/facade/index.ts", "/project/bad/index.ts"],
			new Map([
				["/project/facade/index.ts", empty_ast],
				["/project/bad/index.ts", declaration_ast],
			]),
		);
		expect(violations.filter((item) => item.rule_id() === "facade-file-content")).toHaveLength(1);
	});
});
