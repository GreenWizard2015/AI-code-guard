import { describe, expect, test } from "@jest/globals";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("AstDiskCache callable identity", () => {
	test("treats a callable without identity as a cache miss", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-null-callable-identity",
		);
		const source_file = fixture.path("module.ts");
		const source_text = "export function run(): number { return 1; }\n";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(source_file, source_text);
		const cache = new AstDiskCache({
			repo_root: fixture._root,
			project_identity: "project-a",
			analysis_identity: fixture._identity,
			cache_owner: "typescript",
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: fixture._crypto_adapter,
			unique_token_adapter: fixture._unique_token_adapter,
		});
		cache.write(source_file, source_text, ast_file.normalized());
		const record_path = fixture.cache_record_path("typescript");
		const serialized_record = fixture._file_io.file(record_path).file_text();
		const malformed_record = JSON.stringify(JSON.parse(serialized_record), (key, value) => {
			if (key !== "identity") {
				return value;
			}
			return undefined;
		});
		fixture._file_io.file(record_path).write_text(malformed_record);

		expect(cache.content(source_file, source_text).present()).toBe(false);
	});

	test("removes a callable without identity during cleanup", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-clean-null-identity",
		);
		const source_file = fixture.path("module.ts");
		const source_text = "export function run(): number { return 1; }\n";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(source_file, source_text);
		const cache = new AstDiskCache({
			repo_root: fixture._root,
			project_identity: "project-a",
			analysis_identity: fixture._identity,
			cache_owner: "typescript",
			file_io: fixture._file_io,
			path_adapter: fixture._path_adapter,
			crypto_adapter: fixture._crypto_adapter,
			unique_token_adapter: fixture._unique_token_adapter,
		});
		cache.write(source_file, source_text, ast_file.normalized());
		const record_path = fixture.cache_record_path("typescript");
		const serialized_record = fixture._file_io.file(record_path).file_text();
		const malformed_record = JSON.stringify(JSON.parse(serialized_record), (key, value) => {
			if (key !== "identity") {
				return value;
			}
			return undefined;
		});
		fixture._file_io.file(record_path).write_text(malformed_record);
		cache.clean_unused_records();

		expect(fixture._file_io.file(record_path).path_exists()).toBe(false);
	});
});
