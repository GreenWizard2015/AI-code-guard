import { resolve, sep } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { ProjectPathRelation } from "src/core/project-source/project_path_relation";
import { NodePathAdapter } from "src/node_path_adapter";

describe("project path relation", () => {
	test("classifies a descendant and matches ignored directory names", () => {
		const root = resolve("workspace/project");
		const candidate = resolve(root, "src", "main.ts");
		const relation = new ProjectPathRelation(root, candidate, new NodePathAdapter());

		expect({
			path: relation.path(),
			inside: relation.inside_root(),
			nested: relation.strictly_nested(),
			ignored_directory: relation.contains_any_directory(new Set(["src"])),
		}).toEqual({
			path: ["src", "main.ts"].join(sep),
			inside: true,
			nested: true,
			ignored_directory: true,
		});
	});

	test("classifies the root itself as inside but not nested", () => {
		const root = resolve("workspace/project");
		const relation = new ProjectPathRelation(root, root, new NodePathAdapter());

		expect({ path: relation.path(), inside: relation.inside_root(), nested: relation.strictly_nested() }).toEqual({
			path: "",
			inside: true,
			nested: false,
		});
	});

	test("classifies a sibling path as outside the root", () => {
		const root = resolve("workspace/project");
		const candidate = resolve("workspace/other/main.ts");
		const relation = new ProjectPathRelation(root, candidate, new NodePathAdapter());

		expect({ path: relation.path(), inside: relation.inside_root(), nested: relation.strictly_nested() }).toEqual({
			path: `..${sep}other${sep}main.ts`,
			inside: false,
			nested: false,
		});
	});

	test("does not treat a sibling with a shared text prefix as a descendant", () => {
		const relation = new ProjectPathRelation(
			"/workspace/project",
			"/workspace/project-copy/main.ts",
			new NodePathAdapter(),
		);

		expect({ path: relation.path(), inside: relation.inside_root() }).toEqual({
			path: `..${sep}project-copy${sep}main.ts`,
			inside: false,
		});
	});

	test("matches complete path segments only", () => {
		const relation = new ProjectPathRelation(
			"workspace/project",
			"workspace/project/src/components/main.ts",
			new NodePathAdapter(),
		);

		expect({
			component: relation.contains_any_directory(new Set(["components"])),
			partial: relation.contains_any_directory(new Set(["component"])),
			prefix: relation.contains_any_directory(new Set(["src-components"])),
		}).toEqual({ component: true, partial: false, prefix: false });
	});

	test("returns false when no directory names were supplied", () => {
		const relation = new ProjectPathRelation(
			"workspace/project",
			"workspace/project/src/main.ts",
			new NodePathAdapter(),
		);

		expect(relation.contains_any_directory(new Set())).toBe(false);
	});

	test("normalizes relative root and candidate paths consistently", () => {
		const relation = new ProjectPathRelation(
			"workspace/project",
			"workspace/project/src/main.ts",
			new NodePathAdapter(),
		);

		expect({ path: relation.path(), inside: relation.inside_root() }).toEqual({
			path: ["src", "main.ts"].join(sep),
			inside: true,
		});
	});

	test("falls back to path normalization for noncanonical absolute paths", () => {
		const relation = new ProjectPathRelation(
			"/workspace/project",
			"/workspace/project/src/../outside.ts",
			new NodePathAdapter(),
		);

		expect({ path: relation.path(), inside: relation.inside_root() }).toEqual({
			path: "outside.ts",
			inside: true,
		});
	});

	test("preserves root and separator normalization behavior", () => {
		const path_adapter = new NodePathAdapter();
		const root_relation = new ProjectPathRelation("/", "/workspace/project", path_adapter);
		const trailing_relation = new ProjectPathRelation("/workspace/project/", "/workspace/project/src/", path_adapter);
		const repeated_relation = new ProjectPathRelation("/workspace/project", "/workspace/project//src", path_adapter);

		expect({
			root_path: root_relation.path(),
			trailing_path: trailing_relation.path(),
			repeated_path: repeated_relation.path(),
		}).toEqual({
			root_path: ["workspace", "project"].join(sep),
			trailing_path: "src",
			repeated_path: "src",
		});
	});
});
