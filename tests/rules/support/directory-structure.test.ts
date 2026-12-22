import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { DirectoryStructureRules } from "src/rules/support/directory_structure/directory_structure_rules";
import { DirectoryFacadeRules } from "src/rules/support/directory_structure/directory_facade_rules";
import { DirectorySourceStructure } from "src/rules/support/directory_structure/directory_source_structure";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("directory structure limits", () => {
	test("reports directories with more than 40 code files", () => {
		const root = "/virtual/directory-size-project";
		const files = Object.fromEntries(
			Array.from({ length: 41 }, (_, index) => [`source/file-${index}.ts`, "export const value = 1;\n"]),
		);
		const paths = Object.keys(files).map((file) => join(root, file));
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
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: directory_rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(directory_rules_path_adapter),
			source_structure: directory_rules_source_structure,
			path_adapter: directory_rules_path_adapter,
		});
		const violations = directory_rules.directory_violation(join(root, "source"), root);

		expect(
			violations.map((violation) => ({
				file: violation.file(),
				message: violation.message(),
				rule_id: violation.rule_id(),
			})),
		).toContainEqual(
			expect.objectContaining({
				message: "directory contains too many files (found 41)",
				rule_id: "directory-max-size",
			}),
		);
	});

	test("does not hide directory size behind empty child directories", () => {
		const root = "/virtual/directory-size-project";
		const files = Object.fromEntries(
			Array.from({ length: 41 }, (_, index) => [`source/file-${index}.ts`, "export const value = 1;\n"]),
		);
		const paths = Object.keys(files).map((file) => join(root, file));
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
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: directory_rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(directory_rules_path_adapter),
			source_structure: directory_rules_source_structure,
			path_adapter: directory_rules_path_adapter,
		});
		const violations = directory_rules.directory_violation(join(root, "source"), root);

		expect(
			violations.map((violation) => ({
				file: violation.file(),
				message: violation.message(),
				rule_id: violation.rule_id(),
			})),
		).toContainEqual(
			expect.objectContaining({
				message: "directory contains too many files (found 41)",
				rule_id: "directory-max-size",
			}),
		);
	});

	test("does not exempt a nested functions directory from directory size rules", () => {
		const root = "/virtual/directory-size-project";
		const files = {
			"functions/worker/functions.ts": "export const value = 1;\n",
			"functions/worker/helper.ts": "export const value = 1;\n",
		};
		const paths = Object.keys(files).map((file) => join(root, file));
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
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: directory_rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(directory_rules_path_adapter),
			source_structure: directory_rules_source_structure,
			path_adapter: directory_rules_path_adapter,
		});
		const violations = directory_rules.directory_violation(join(root, "functions/worker"), root);

		expect(violations.map((item) => ({ message: item.message(), rule_id: item.rule_id() }))).toEqual([
			{ message: "directory contains too few files (found 2)", rule_id: "directory-min-size" },
		]);
	});
});
