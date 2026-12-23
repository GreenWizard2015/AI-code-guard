import { homedir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { TextFileDiscovery } from "src/core/discovery/text_file_discovery";
import { LintInputFileSelector } from "src/core/lint-run/lint_input_file_selector";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { CountingProjectSourceIO } from "tests/io/counting_project_source_io";

describe("lint input selection", () => {
	test("reuses Gitignore matchers within a selection and refreshes them for the next selection", () => {
		const root = "/virtual/input-selection-gitignore-reuse";
		const ignored_file = join(root, "ignored.ts");
		const sources = new Map([
			[join(root, ".gitignore"), "ignored.ts\n"],
			[ignored_file, "export const ignored = true;\n"],
			[join(root, "kept.ts"), "export const kept = true;\n"],
		]);
		const path_adapter = new NodePathAdapter();
		const source_io = new CountingProjectSourceIO(new InMemoryProjectSourceIO(sources, path_adapter));
		const operating_system = new NodePlatformAdapter();
		const selector = new LintInputFileSelector(
			new TextFileDiscovery(source_io, path_adapter, operating_system),
			source_io,
			path_adapter,
			operating_system,
		);

		const first = selector.input_files(root, []);
		const first_ignore_reads = source_io.source_text_calls();
		sources.set(join(root, ".gitignore"), "kept.ts\n");
		const second = selector.input_files(root, []);

		expect({
			first_files: first.files,
			first_ignore_reads,
			second_files: second.files,
			second_ignore_file_count: second.ignore_files.length,
			second_ignore_files: Object.fromEntries(second.ignore_files.map((file) => [file, true])),
		}).toEqual({
			first_files: [join(root, "kept.ts")],
			first_ignore_reads: 1,
			second_files: [ignored_file],
			second_ignore_file_count: 4,
			second_ignore_files: {
				[join(homedir(), ".config", "git", "ignore")]: true,
				[join(homedir(), ".gitignore_global")]: true,
				[join(root, ".git", "info", "exclude")]: true,
				[join(root, ".gitignore")]: true,
			},
		});
	});

	test("filters a path ignored by the legacy global ignore file", () => {
		const root = "/virtual/input-selection-legacy-global-ignore";
		const service_file = join(root, "service.ts");
		const path_adapter = new NodePathAdapter();
		const source_io = new InMemoryProjectSourceIO(
			new Map([
				[join(homedir(), ".gitignore_global"), "service.ts\n"],
				[service_file, "export const service = true;\n"],
			]),
			path_adapter,
		);
		const operating_system = new NodePlatformAdapter();
		const selector = new LintInputFileSelector(
			new TextFileDiscovery(source_io, path_adapter, operating_system),
			source_io,
			path_adapter,
			operating_system,
		);

		expect(selector.input_files(root, []).files).toEqual([]);
	});
});
