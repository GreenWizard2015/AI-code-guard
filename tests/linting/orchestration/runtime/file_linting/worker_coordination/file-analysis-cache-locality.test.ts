import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { FileAnalysisCache } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";
import { FileAnalysisCacheLocalityScenario } from "tests/linting/orchestration/runtime/file_linting/worker_coordination/file-analysis-cache-locality-scenario";

describe("FileAnalysisCache locality", () => {
	test("reuses diagnostics for unchanged source content", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity: fixture._analysis_identity.context([fixture._record]),
				file_io: fixture._file_io,
				source_io: fixture._source_io,
				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		const input = { file: fixture._file, text: fixture._text, ignored: false };
		cache.write(input, [fixture._violation]);
		const result = cache.cached_violations(input);

		expect({ available: result.available, diagnostics: result.value.length }).toEqual({
			available: true,
			diagnostics: 1,
		});
	});

	test("recomputes only the file whose source content changed", () => {
		const adapters = new TypeScriptAstAdapters();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapters.dependencies().typescript);
		const scenario = new FileAnalysisCacheLocalityScenario(
			fixture_builder,
			new InMemoryFileIO(),
			new NodePathAdapter(),
		);
		const result = scenario.after_changing_one_source();

		expect(result).toEqual({ changed_file_cached: false, untouched_file_cached: true });
	});
});
