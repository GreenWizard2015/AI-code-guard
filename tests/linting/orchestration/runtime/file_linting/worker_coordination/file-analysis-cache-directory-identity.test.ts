import { dirname, join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { FileAnalysisCache } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";
import { CountingProjectAnalysisIdentity } from "tests/linting/orchestration/runtime/file_linting/worker_coordination/counting-project-analysis-identity";

describe("FileAnalysisCache directory identity", () => {
	test("reads each source parent directory identity once per cache instance", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const analysis_identity = new CountingProjectAnalysisIdentity(fixture._analysis_identity);
		const cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity,
				context_identity: analysis_identity.context([fixture._record]),
				file_io: fixture._file_io,
				source_io: fixture._source_io,
				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		const input = { file: fixture._file, text: fixture._text, ignored: false };
		cache.write(input, [fixture._violation]);
		cache.cached_violations(input);

		expect(analysis_identity.directory_identity_calls()).toBe(1);
	});

	test("reads changed directory contents in a new cache instance", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const analysis_identity = new CountingProjectAnalysisIdentity(fixture._analysis_identity);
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
		fixture._file_io.create_directory(join(dirname(fixture._file), "new-directory"));
		const second_cache = new FileAnalysisCache(options, new NodePathAdapter());
		const result = second_cache.cached_violations(input);

		expect({ available: result.available, identity_calls: analysis_identity.directory_identity_calls() }).toEqual({
			available: false,
			identity_calls: 2,
		});
	});
});
