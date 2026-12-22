import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { RULE_DATA_BY_ID, RULE_DOCUMENT_PATHS_BY_ID } from "constants/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { DirectorySourceStructure } from "src/rules/support/directory_structure/directory_source_structure";

describe("rule catalog dependency boundary", () => {
	test("keeps catalog modules out of low-level constants", () => {
		const source = readFileSync(resolve(process.cwd(), "src/constants.ts"), "utf8");
		const directory_structure = new DirectorySourceStructure(new NodePathAdapter());
		const source_analysis = directory_structure.source_analysis({
			files: [
				"/project/src/rules/support/directory_structure/feature.ts",
				"/project/src/rules/support/directory_structure/feature.test.ts",
			],
			diagnostic_root: "/project",
		});

		expect({
			catalog_imported: source.includes('from "src/rules/catalog/'),
			registry_populated: RULE_DATA_BY_ID.size > 0,
			mixed_directory_rules: source_analysis.test_production_violations.map((violation) => violation.rule_id()),
		}).toEqual({
			catalog_imported: false,
			registry_populated: true,
			mixed_directory_rules: ["test-production-directory-mix"],
		});
	});

	test("keeps catalog modules out of rule constants while resolving metadata", () => {
		const source = readFileSync(resolve(process.cwd(), "src/rules/constants.ts"), "utf8");
		const directory = "/project/src/rules/support/directory_structure";
		const directory_structure = new DirectorySourceStructure(new NodePathAdapter());
		const source_subdirectory_violations = directory_structure.source_subdirectory_violation({
			directory,
			diagnostic_root: "/project",
			source_directory_children: new Map([
				[
					directory,
					new Set(Array.from({ length: 11 }, (_, index) => `${directory}/child_${index}`)),
				],
			]),
		});

		expect({
			catalog_imported: source.includes('from "src/rules/catalog/'),
			metadata: RULE_DATA_BY_ID.get("typescript-console-in-test"),
			document_paths: RULE_DOCUMENT_PATHS_BY_ID.get("typescript-console-in-test"),
			subdirectory_rule_ids: source_subdirectory_violations.map((violation) => violation.rule_id()),
		}).toMatchObject({
			catalog_imported: false,
			metadata: { message: "do not use console in tests", scope_category: "file" },
			document_paths: ["docs/rules/typescript/console-in-test.md"],
			subdirectory_rule_ids: ["directory-max-source-subdirectories"],
		});
	});
});
