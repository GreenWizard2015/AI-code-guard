import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

describe("AstDiskCache source snapshots", () => {
	test("does not reuse an entry for a different supplied source snapshot", () => {
		const ast_model = new AstModel("python");
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-snapshot-mismatch",
		);
		const source_file = fixture.path("module.py");
		fixture.write(source_file, "value = 1\n");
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
		cache.write(source_file, "value = 1\n", ast_model.empty_ast_file());

		expect(cache.content(source_file, "value = 2\n").present()).toBe(false);
	});

	test("does not reuse a cleanup-retained entry after the requested source changes", () => {
		const ast_model = new AstModel("python");
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-cleanup-snapshot-mismatch",
		);
		const source_file = fixture.path("module.py");
		fixture.write(source_file, "value = 1\n");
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
		cache.write(source_file, "value = 1\n", ast_model.empty_ast_file());
		cache.clean_unused_records();

		expect(cache.content(source_file, "value = 2\n").present()).toBe(false);
	});

	test("persists the supplied snapshot without rereading changed source text", () => {
		const ast_model = new AstModel("python");
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-snapshot-update",
		);
		const source_file = fixture.path("module.py");
		fixture.write(source_file, "value = 1\n");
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
		cache.write(source_file, "value = 1\n", ast_model.empty_ast_file());
		fixture.write(source_file, "value = 2\n");

		expect(cache.content(source_file, "value = 1\n").present()).toBe(true);
	});
});
