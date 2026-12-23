import { describe, expect, test } from "@jest/globals";
import { IGNORED_DIRS, SOURCE_EXTENSIONS } from "src/constants";
import { LintFileDiscovery } from "src/core/discovery/lint_file_discovery";
import { LintInputFileDiscovery } from "src/core/discovery/lint_input_file_discovery";
import { TextFileDiscovery } from "src/core/discovery/text_file_discovery";
import { GitIgnoredPaths } from "src/git_ignored_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";

describe("source path discovery", () => {
	test("assembles input files with the configured path adapter", () => {
		const root = "/virtual/input-file-discovery";
		const path_adapter = new NodePathAdapter();
		const operating_system = new NodePlatformAdapter();
		const source_file = path_adapter.join(root, "src", "main.ts");
		const source_io = new InMemoryProjectSourceIO(new Map([[source_file, "export const value = 1;\n"]]), path_adapter);
		const discovery = new LintInputFileDiscovery({
			repo_root: root,
			explicit_files: [],
			ignored_directories: new Set(),
			text_files: new TextFileDiscovery(source_io, path_adapter, operating_system),
			source_io,
			path_adapter,
			operating_system,
		});
		const inputs = discovery.input_files(discovery.candidate_state());

		expect({ files: inputs.files, project_files: inputs.project_files }).toEqual({
			files: [source_file],
			project_files: [source_file],
		});
	});

	test("returns only supported source files from the project snapshot", () => {
		const root = "/virtual/project";
		const source_io = new InMemoryProjectSourceIO(
			new Map([
				[`${root}/src/service.ts`, "export class Service {}"],
				[`${root}/src/worker.py`, "class Worker: pass"],
				[`${root}/README.md`, "project documentation"],
			]),
			new NodePathAdapter(),
		);
		const discovery = new LintFileDiscovery(
			root,
			new Set(),
			source_io,
			new GitIgnoredPaths(root, source_io, new NodePathAdapter(), new NodePlatformAdapter()),
			new NodePathAdapter(),
		);
		const files = discovery.walk_files_from(source_io.source_paths(root, IGNORED_DIRS));

		expect(files).toEqual([`${root}/src/service.ts`, `${root}/src/worker.py`]);
	});

	test("uses the shared source extension policy", () => {
		const root = "/virtual/project";
		const source_file = `${root}/src/service.discovery-test`;
		const source_io = new InMemoryProjectSourceIO(new Map([[source_file, "source"]]), new NodePathAdapter());
		const discovery = new LintFileDiscovery(
			root,
			new Set(),
			source_io,
			new GitIgnoredPaths(root, source_io, new NodePathAdapter(), new NodePlatformAdapter()),
			new NodePathAdapter(),
		);
		const added_extension = ".discovery-test";
		let files: string[] = [];
		SOURCE_EXTENSIONS.add(added_extension);
		try {
			files = discovery.walk_files_from(source_io.source_paths(root, IGNORED_DIRS));
		} finally {
			SOURCE_EXTENSIONS.delete(added_extension);
		}

		expect(files).toEqual([source_file]);
	});

	test("excludes files below explicitly ignored directories", () => {
		const root = "/virtual/project";
		const ignored_directory = `${root}/src/generated`;
		const source_io = new InMemoryProjectSourceIO(
			new Map([
				[`${root}/src/service.ts`, "export class Service {}"],
				[`${ignored_directory}/nested/deep/generated.ts`, "export class Generated {}"],
			]),
			new NodePathAdapter(),
		);
		const discovery = new LintFileDiscovery(
			root,
			new Set([ignored_directory]),
			source_io,
			new GitIgnoredPaths(root, source_io, new NodePathAdapter(), new NodePlatformAdapter()),
			new NodePathAdapter(),
		);
		const files = discovery.walk_files_from(source_io.source_paths(root, IGNORED_DIRS));

		expect(files).toEqual([`${root}/src/service.ts`]);
	});

	test("rejects paths outside the repository before checking ignored ancestors", () => {
		const root = "/virtual/project-boundary";
		const source_io = new InMemoryProjectSourceIO(new Map(), new NodePathAdapter());
		const discovery = new LintFileDiscovery(
			root,
			new Set(),
			source_io,
			new GitIgnoredPaths(root, source_io, new NodePathAdapter(), new NodePlatformAdapter()),
			new NodePathAdapter(),
		);
		const outside = "/virtual/another-project/src/service.ts";

		expect(discovery.walk_files_from([outside])).toEqual([]);
	});
});
