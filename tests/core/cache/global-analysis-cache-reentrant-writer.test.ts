import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import { GlobalAnalysisCache } from "src/core/cache/global_analysis_cache";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { CachePublicationConcurrentWriterFileIO } from "tests/bridge/ts/core/cache/cache_publication_concurrent_writer_file_io";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";
import { GlobalAnalysisCacheReentrantWriterScenario } from "tests/core/cache/global-analysis-cache-reentrant-writer-scenario";

describe("GlobalAnalysisCache reentrant writers", () => {
	test("reclaims abandoned temporaries before publishing", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const adapter_dependencies = ast_adapters.dependencies();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapter_dependencies.typescript);
		const fixture = fixture_builder.create(new InMemoryFileIO());
		const cache = new GlobalAnalysisCache(fixture.global_cache_options(new Set([fixture._file]), new Set(), []));
		const cache_directory = join(fixture._root, AI_CODE_GUARD_DIRECTORY, "cache", "global");
		const abandoned_temporary = join(
			cache_directory,
			`abandoned.json.${process.pid}.00000000-0000-4000-8000-000000000002.tmp`,
		);
		fixture._file_io.create_directory(cache_directory);
		fixture._file_io.file(abandoned_temporary).write_text("abandoned temporary record");

		cache.write([fixture._violation]);
		const result = cache.cached_violations();
		const abandoned_exists = fixture._file_io.file(abandoned_temporary).path_exists();
		expect({ abandoned_exists, available: result.available }).toEqual({
			abandoned_exists: false,
			available: true,
		});
	});

	test("keeps nested writer temporary files isolated", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const adapter_dependencies = ast_adapters.dependencies();
		const file_io = new CachePublicationConcurrentWriterFileIO();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapter_dependencies.typescript);
		const fixture = fixture_builder.create(file_io);
		const scenario = new GlobalAnalysisCacheReentrantWriterScenario({ file_io, fixture });
		const result = scenario.nested_writer_temporary_state();
		expect(result).toEqual({
			nested_write_count: 1,
			remaining_temporary_files: [],
		});
	});

	test("publishes the outer result after a reentrant writer", () => {
		const ast_adapters = new TypeScriptAstAdapters();
		const adapter_dependencies = ast_adapters.dependencies();
		const file_io = new CachePublicationConcurrentWriterFileIO();
		const fixture_builder = new CacheFixtureBuilder(new SourceFileMapCache(), adapter_dependencies.typescript);
		const fixture = fixture_builder.create(file_io);
		const scenario = new GlobalAnalysisCacheReentrantWriterScenario({ file_io, fixture });
		const result = scenario.published_result_state();
		expect(result).toEqual({
			first_available: true,
			first_messages: [result.expected_message],
			second_available: true,
			second_messages: [result.expected_message],
			expected_message: result.expected_message,
		});
	});
});
