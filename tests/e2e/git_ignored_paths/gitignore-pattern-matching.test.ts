import { homedir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { GitIgnoredPaths } from "src/git_ignored_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";

describe("gitignore parser", () => {
	test("evaluates global ignore patterns relative to a repository outside the home directory", () => {
		const root = "/virtual/external-repository";
		const global_ignore = join(homedir(), ".config", "git", "ignore");
		const io = new InMemoryProjectSourceIO(new Map([[global_ignore, "*.ts\n/generated/\n"]]), new NodePathAdapter());
		const files = ["service.ts", "generated/build.js", "src/generated/keep.js"].map((file) => join(root, file));
		const ignored_paths = new GitIgnoredPaths(root, io, new NodePathAdapter(), new NodePlatformAdapter());
		const visible_files = ignored_paths.filter(files);

		expect(visible_files.map((file) => relative(root, file))).toEqual(["src/generated/keep.js"]);
	});

	test("applies legacy global patterns to repository paths", () => {
		const root = "/virtual/gitignore-legacy-global";
		const global_ignore = join(homedir(), ".gitignore_global");
		const io = new InMemoryProjectSourceIO(new Map([[global_ignore, "*.cache\n"]]), new NodePathAdapter());
		const files = ["state.cache", "state.json"].map((file) => join(root, file));
		const ignored_paths = new GitIgnoredPaths(root, io, new NodePathAdapter(), new NodePlatformAdapter());
		const visible_files = ignored_paths.filter(files);

		expect(visible_files.map((file) => relative(root, file))).toEqual(["state.json"]);
	});
});
