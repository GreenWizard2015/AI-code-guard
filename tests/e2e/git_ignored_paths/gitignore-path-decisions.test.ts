import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { GitIgnoredPaths } from "src/git_ignored_paths";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";

describe("gitignore path decisions", () => {
	test("retains absent global and repository excludes for cache validation", () => {
		const root = "/virtual/gitignore-absent-inputs";
		const ignored_paths = new GitIgnoredPaths(
			root,
			new InMemoryProjectSourceIO(new Map(), new NodePathAdapter()),
			new NodePathAdapter(),
			new NodePlatformAdapter(),
		);
		ignored_paths.filter([join(root, "sample.ts")]);
		const configuration_files = ignored_paths.configuration_files();
		expect({
			count: configuration_files.length,
			global_config: configuration_files[0],
			legacy_global: configuration_files[1],
			repository_exclude: configuration_files[2],
			repository_config: configuration_files[3],
		}).toEqual({
			count: 4,
			global_config: join(homedir(), ".config", "git", "ignore"),
			legacy_global: join(homedir(), ".gitignore_global"),
			repository_exclude: join(root, ".git", "info", "exclude"),
			repository_config: join(root, ".gitignore"),
		});
	});

	test("filters files ignored by the legacy global configuration", () => {
		const root = "/virtual/gitignore-legacy-global";
		const source_io = new InMemoryProjectSourceIO(
			new Map([[join(homedir(), ".gitignore_global"), "*.cache\n"]]),
			new NodePathAdapter(),
		);
		const ignored_paths = new GitIgnoredPaths(root, source_io, new NodePathAdapter(), new NodePlatformAdapter());
		const candidate = join(root, "result.cache");

		expect(ignored_paths.filter([candidate])).toEqual([]);
	});
});
