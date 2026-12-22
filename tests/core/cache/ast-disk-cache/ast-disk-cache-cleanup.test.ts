import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { AST_ANALYSIS_CACHE_VERSION } from "src/core/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { AstDiskCacheReadCountingFileIO } from "tests/core/cache/ast-disk-cache-read-counting-file-io";

describe("AstDiskCache record cleanup", () => {
	test("reclaims abandoned temporary AST records while retaining a live writer's file", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-temporary-cleanup",
		);
		const cache_directory = join(fixture._root, ".ai-code-guard", "cache", "ast", "python");
		fixture._file_io.create_directory(cache_directory);
		const abandoned = join(cache_directory, "orphan.json.2147483647.00000000-0000-4000-8000-000000000000.tmp");
		const active = join(cache_directory, `active.json.${process.ppid}.00000000-0000-4000-8000-000000000001.tmp`);
		fixture._file_io.file(abandoned).write_text("orphan");
		fixture._file_io.file(active).write_text("owned by a live process");
		const cache = new AstDiskCache({
			repo_root: fixture._root,
			project_identity: "project-a",
			analysis_identity: fixture._identity,
			cache_owner: "python",
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: fixture._crypto_adapter,
			unique_token_adapter: fixture._unique_token_adapter,
		});

		cache.clean_unused_records();

		expect({
			abandoned: fixture._file_io.file(abandoned).path_exists(),
			active: fixture._file_io.file(active).path_exists(),
		}).toEqual({ abandoned: false, active: true });
	});

	test("keeps a valid AST cache record during cleanup", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-valid-cleanup-record",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "python", normalized_ast);
		const cache_directory = join(fixture._root, ".ai-code-guard", "cache", "ast", "python");

		cache.clean_unused_records();

		expect({
			cached_records: fixture._file_io.list_files(cache_directory).length,
			cache_entry_present: cache.content(source_file, source_text).present(),
		}).toEqual({ cached_records: 1, cache_entry_present: true });
	});

	test("reads each live AST payload once across cleanup and retrieval", () => {
		const file_io = new AstDiskCacheReadCountingFileIO();
		const fixture = new AstDiskCacheFixture(
			file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-cleanup-single-read",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "python", normalized_ast);
		const cache_record = fixture.cache_record_path("python");
		file_io.reset_file_reads();

		cache.clean_unused_records();
		const cached = cache.content(source_file, source_text);

		expect({ present: cached.present(), payload_reads: file_io.file_read_count(cache_record) }).toEqual({
			present: true,
			payload_reads: 1,
		});
	});

	test("removes cached AST records from an older schema version", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-old-schema",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "python", normalized_ast);
		const path = fixture.cache_record_path("python");
		const stored_record = fixture._file_io.file(path).file_text();
		const stale_record = stored_record.replace(
			`"cache_version":${AST_ANALYSIS_CACHE_VERSION}`,
			`"cache_version":${AST_ANALYSIS_CACHE_VERSION - 1}`,
		);
		fixture._file_io.file(path).write_text(stale_record);

		cache.clean_unused_records();

		expect(fixture._file_io.list_files(join(fixture._root, ".ai-code-guard", "cache", "ast", "python"))).toEqual([]);
	});

	test("removes a structurally invalid AST cache record during cleanup", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-null-cleanup-record",
		);
		const cache_directory = join(fixture._root, ".ai-code-guard", "cache", "ast", "python");
		fixture._file_io.create_directory(cache_directory);
		fixture._file_io.file(join(cache_directory, "invalid.json")).write_text("null");
		const cache = new AstDiskCache({
			repo_root: fixture._root,
			project_identity: "project-a",
			analysis_identity: fixture._identity,
			cache_owner: "python",
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: fixture._crypto_adapter,
			unique_token_adapter: fixture._unique_token_adapter,
		});

		cache.clean_unused_records();

		expect(fixture._file_io.list_files(cache_directory)).toEqual([]);
	});

	test("keeps records when directory listing returns no entries", () => {
		const file_io = new AstDiskCacheReadCountingFileIO(true);
		const fixture = new AstDiskCacheFixture(
			file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-unreadable-cleanup",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const cache = fixture.cache_for(source_file, source_text, "python", ast_model.empty_ast_file());

		cache.clean_unused_records();
		expect(cache.content(source_file, source_text).present()).toBe(true);
	});
});
