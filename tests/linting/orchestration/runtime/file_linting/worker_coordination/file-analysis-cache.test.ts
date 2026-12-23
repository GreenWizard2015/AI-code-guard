import { dirname, join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { FileAnalysisCache } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";
import { UnreadableDirectoryFileIO } from "tests/linting/orchestration/runtime/file_linting/worker_coordination/unreadable-directory-file-io";

describe("FileAnalysisCache", () => {
	test("reuses diagnostics for unchanged source content", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		const hit = cache.cached_violations({ file: fixture._file, text: fixture._text, ignored: false });

		expect({
			available: hit.available,
			details: hit.value.map((item) => ({
				file: item.file(),
				line: item.line(),
				message: item.message(),
				hint: item.hint(),
				rule_id: item.rule_id(),
				scope_category: item.scope_category(),
			})),
		}).toEqual({
			available: true,
			details: [
				{
					file: fixture._violation.file(),
					line: fixture._violation.line(),
					message: fixture._violation.message(),
					hint: fixture._violation.hint(),
					rule_id: fixture._violation.rule_id(),
					scope_category: fixture._violation.scope_category(),
				},
			],
		});
	});

	test("rejects changed source, ignored mode, and project context", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		const changed = cache.cached_violations({
			file: fixture._file,
			text: "export const value = 2;\n",
			ignored: false,
		});
		const ignored = cache.cached_violations({ file: fixture._file, text: fixture._text, ignored: true });
		const changed_record = fixtures.source_record(fixture._file, "changed project context");
		const changed_context_cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity: fixture._analysis_identity.context([changed_record]),
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		const changed_context = changed_context_cache.cached_violations({
			file: fixture._file,
			text: fixture._text,
			ignored: false,
		});

		expect({ changed: changed.available, ignored: ignored.available, context: changed_context.available }).toEqual({
			changed: false,
			ignored: false,
			context: false,
		});
	});

	test("keeps cached diagnostics when report publication leaves the directory tree unchanged", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
		const context_identity = fixture._analysis_identity.context([fixture._record]);
		const cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		const temporary_report_directory = join(fixture._root, ".ai-code-guard-task-report-tmp");
		fixture._file_io.create_directory(temporary_report_directory);
		fixture._file_io.remove_directory(temporary_report_directory);
		const unchanged = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		expect(unchanged.cached_violations({ file: fixture._file, text: fixture._text, ignored: false }).available).toBe(
			true,
		);
	});

	test("invalidates cached diagnostics when TypeScript resolution changes", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
		const context_identity = fixture._analysis_identity.context([fixture._record]);
		const cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		fixture.write_source(
			fixture._typescript_config_file,
			'{"compilerOptions":{"baseUrl":".","paths":{"alias/*":["second/*"]}}}\n',
		);
		const refreshed = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		expect(refreshed.cached_violations({ file: fixture._file, text: fixture._text, ignored: false }).available).toBe(
			false,
		);
	});

	test("invalidates cached diagnostics when a source directory appears", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
		const context_identity = fixture._analysis_identity.context([fixture._record]);
		const cache = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		fixture._file_io.create_directory(join(fixture._root, "src", "widgets"));
		const refreshed = new FileAnalysisCache(
			{
				repo_root: fixture._root,
				analysis_identity: fixture._analysis_identity,
				context_identity,
				file_io: fixture._file_io,
				source_io: fixture._source_io,

				typescript: fixture._typescript,
			},
			new NodePathAdapter(),
		);

		expect(refreshed.cached_violations({ file: fixture._file, text: fixture._text, ignored: false }).available).toBe(
			false,
		);
	});

	test("removes cached diagnostics for deleted project files", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, []);
		cache.clean_unused_records([]);

		expect(fixture._file_io.list_files(join(fixture._root, ".ai-code-guard", "cache", "file"))).toEqual([]);
	});

	test("rejects malformed cached diagnostics", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		const corrupted = fixture.corrupt_cache("file");

		expect({
			corrupted,
			available: cache.cached_violations({ file: fixture._file, text: fixture._text, ignored: false }).available,
		}).toEqual({
			corrupted: true,
			available: false,
		});
	});

	test("treats null diagnostics as a cache miss", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		const corrupted = fixture.corrupt_with_null_diagnostic("file");

		expect({
			corrupted,
			available: cache.cached_violations({ file: fixture._file, text: fixture._text, ignored: false }).available,
		}).toEqual({
			corrupted: true,
			available: false,
		});
	});

	test("removes cache entries with invalid records during cleanup", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const fixture = fixtures.create(new InMemoryFileIO());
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
		cache.write({ file: fixture._file, text: fixture._text, ignored: false }, [fixture._violation]);
		fixture.corrupt_cache("file");
		cache.clean_unused_records([fixture._record]);

		expect(fixture._file_io.list_files(join(fixture._root, ".ai-code-guard", "cache", "file"))).toEqual([]);
	});

	test("treats directory fingerprint failures as misses and skips cache writes", () => {
		const fixtures = new CacheFixtureBuilder(
			new SourceFileMapCache(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const file_io = new UnreadableDirectoryFileIO();
		const fixture = fixtures.create(file_io);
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
		const source_directory = dirname(fixture._file);
		const cache_directory = join(fixture._root, ".ai-code-guard", "cache", "file");
		file_io.create_directory(cache_directory);
		file_io.deny_directory_reads(source_directory);
		const input = { file: fixture._file, text: fixture._text, ignored: false };
		const cached = cache.cached_violations(input);
		cache.write(input, [fixture._violation]);

		expect({ cached: cached.available, written_files: file_io.list_files(cache_directory) }).toEqual({
			cached: false,
			written_files: [],
		});
	});
});
