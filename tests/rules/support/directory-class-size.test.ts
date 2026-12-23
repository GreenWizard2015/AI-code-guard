import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { DirectoryFacadeRules } from "src/rules/support/directory_structure/directory_facade_rules";
import { DirectorySourceStructure } from "src/rules/support/directory_structure/directory_source_structure";
import { DirectoryStructureRules } from "src/rules/support/directory_structure/directory_structure_rules";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import type { AstClassNode } from "src/types";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("directory implementation class limits", () => {
	test("reports more than fifteen implementation classes", () => {
		const root = "/virtual/directory-class-size-project";
		const implementation_class: AstClassNode = {
			identity: { name: "ValueStore", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: {
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
			},
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const paths = Array.from({ length: 16 }, (_, index) => join(root, "feature", `item-${index}.ts`));
		const class_counts = new Map(paths.map((file) => [file, [implementation_class]]));
		const rules_path_adapter = new NodePathAdapter();
		const rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			rules_path_adapter,
		);
		const rules_source_structure = new DirectorySourceStructure(rules_path_adapter);
		const rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(rules_path_adapter),
			source_structure: rules_source_structure,
			path_adapter: rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		rules.append_directory_violations(violations, paths, root, class_counts, new Map());

		expect(
			violations.map((violation) => ({ message: violation.message(), rule_id: violation.rule_id() })),
		).toContainEqual(
			expect.objectContaining({
				rule_id: "directory-class-max-size",
				message: "directory contains too many classes (found 16)",
			}),
		);
	});

	test("counts classes from direct files, not their child directories", () => {
		const root = "/virtual/directory-class-size-project";
		const implementation_class: AstClassNode = {
			identity: { name: "ValueStore", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: {
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
			},
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const paths = [
			...Array.from({ length: 2 }, (_, index) => join(root, "feature", `root-${index}.ts`)),
			...Array.from({ length: 3 }, (_, index) => join(root, "feature", "child", `item-${index}.ts`)),
		];
		const class_counts = new Map(paths.map((file) => [file, [implementation_class]]));
		const rules_path_adapter = new NodePathAdapter();
		const rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			rules_path_adapter,
		);
		const rules_source_structure = new DirectorySourceStructure(rules_path_adapter);
		const rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(rules_path_adapter),
			source_structure: rules_source_structure,
			path_adapter: rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		rules.append_directory_violations(violations, paths, root, class_counts, new Map());

		expect(violations.map((violation) => violation.rule_id())).not.toContain("directory-class-min-size");
	});

	test("does not count interfaces as implementation classes", () => {
		const root = "/virtual/directory-class-size-project";
		const implementation_class: AstClassNode = {
			identity: { name: "ValueStore", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: {
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
			},
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const type_contract: AstClassNode = {
			...implementation_class,
			identity: { ...implementation_class.identity, name: "ValueContract" },
			classification: { ...implementation_class.classification, type_contract: true },
		};
		const paths = Array.from({ length: 3 }, (_, index) => join(root, "feature", `item-${index}.ts`));
		const mixed_declarations = [...Array.from({ length: 10 }, () => type_contract), implementation_class];
		const class_counts = new Map(paths.map((file) => [file, mixed_declarations]));
		const rules_path_adapter = new NodePathAdapter();
		const rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			rules_path_adapter,
		);
		const rules_source_structure = new DirectorySourceStructure(rules_path_adapter);
		const rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(rules_path_adapter),
			source_structure: rules_source_structure,
			path_adapter: rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		rules.append_directory_violations(violations, paths, root, class_counts, new Map());

		expect(violations.filter((violation) => violation.rule_id().startsWith("directory-class-")).length).toBe(0);
	});

	test("does not require placeholder classes when focused child directories own them", () => {
		const root = "/virtual/directory-class-size-project";
		const implementation_class: AstClassNode = {
			identity: { name: "ValueStore", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: {
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
			},
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const paths = [
			join(root, "feature", "index.ts"),
			join(root, "feature", "collector", "collector.ts"),
			join(root, "feature", "collector", "matcher.ts"),
			join(root, "feature", "collector", "mapper.ts"),
		];
		const class_counts = new Map(paths.map((file) => [file, [implementation_class]]));
		const rules_path_adapter = new NodePathAdapter();
		const rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			rules_path_adapter,
		);
		const rules_source_structure = new DirectorySourceStructure(rules_path_adapter);
		const rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: paths },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(rules_path_adapter),
			source_structure: rules_source_structure,
			path_adapter: rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		rules.append_directory_violations(violations, paths, root, class_counts, new Map());

		expect(violations.filter((violation) => violation.rule_id() === "directory-class-min-size")).toEqual([]);
	});

	test("requires three implementation classes at the project root", () => {
		const root = "/virtual/directory-class-size-project";
		const implementation_class: AstClassNode = {
			identity: { name: "ValueStore", start: 0, end: 1, lines: 1, sloc: 1 },
			structure: { methods: [], interfaces: [], base_class_names: [], dependencies: [] },
			classification: {
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
			},
			field_analysis: { callback_fields: 0, inline_callback_fields: 0, fields: [], untyped_fields: [] },
		};
		const file = join(root, "performance_report.py");
		const rules_path_adapter = new NodePathAdapter();
		const rules_module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
			rules_path_adapter,
		);
		const rules_source_structure = new DirectorySourceStructure(rules_path_adapter);
		const rules = new DirectoryStructureRules({
			directory_files: { virtual_project: true, files: [file] },
			file_io: new InMemoryFileIO(),
			module_declarations_rule: rules_module_declarations_rule,
			facade_rules: new DirectoryFacadeRules(rules_path_adapter),
			source_structure: rules_source_structure,
			path_adapter: rules_path_adapter,
		});
		const violations: ViolationContract[] = [];
		rules.append_directory_violations(violations, [file], root, new Map([[file, [implementation_class]]]), new Map());

		expect(violations.filter((violation) => violation.rule_id() === "directory-class-min-size")).toHaveLength(1);
	});
});
