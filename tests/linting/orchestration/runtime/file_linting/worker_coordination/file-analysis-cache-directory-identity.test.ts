import { dirname, join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { FileAnalysisCache } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";

describe("FileAnalysisCache directory identity", () => {
	test("reuses cached diagnostics when a non-source file is added beside a source", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const options = {
			repo_root: fixture._root,
			analysis_identity: fixture._analysis_identity,
			context_identity: fixture._analysis_identity.context([fixture._record]),
			file_io: fixture._file_io,
			source_io: fixture._source_io,
			typescript: fixture._typescript,
		};
		const first_cache = new FileAnalysisCache(options, new NodePathAdapter());
		const input = { file: fixture._file, text: fixture._text, ignored: false };
		first_cache.write(input, [fixture._violation]);
		fixture._file_io.file(join(dirname(fixture._file), "README.md")).write_text("Documentation only.\n");
		const second_cache = new FileAnalysisCache(options, new NodePathAdapter());

		expect(second_cache.cached_violations(input).available).toBe(true);
	});

	test("invalidates when a source file is added beside a cached source", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const analysis_identity = fixture._analysis_identity;
		const options = {
			repo_root: fixture._root,
			analysis_identity,
			context_identity: analysis_identity.context([fixture._record]),
			file_io: fixture._file_io,
			source_io: fixture._source_io,
			typescript: fixture._typescript,
		};
		const first_cache = new FileAnalysisCache(options, new NodePathAdapter());
		const input = { file: fixture._file, text: fixture._text, ignored: false };
		first_cache.write(input, [fixture._violation]);
		fixture._file_io.file(join(dirname(fixture._file), "new-source.ts")).write_text("export const added = true;\n");
		const second_cache = new FileAnalysisCache(options, new NodePathAdapter());
		const result = second_cache.cached_violations(input);

		expect(result.available).toBe(false);
	});
});
