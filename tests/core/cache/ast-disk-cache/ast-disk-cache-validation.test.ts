import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { AstDiskCacheReadCountingFileIO } from "tests/core/cache/ast-disk-cache-read-counting-file-io";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("AstDiskCache record validation", () => {
	test("does not reread unrelated cached sources while rebuilding an AST cache", () => {
		const file_io = new AstDiskCacheReadCountingFileIO();
		const fixture = new AstDiskCacheFixture(
			file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-unrelated-source-reread",
		);
		const requested_source = fixture.path("requested.py");
		const unrelated_source = fixture.path("unrelated.py");
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(requested_source, "value = 1\n", "python", normalized_ast);
		fixture.write(unrelated_source, "other = 2\n");
		cache.write(unrelated_source, "other = 2\n", normalized_ast);
		file_io.reset_file_reads();

		cache.clean_to_snapshot(new Map([[requested_source, "value = 1\n"]]));
		const requested_entry = cache.content(requested_source, "value = 1\n");

		expect({
			requested_present: requested_entry.present(),
			unrelated_source_reads: file_io.file_read_count(unrelated_source),
		}).toEqual({ requested_present: true, unrelated_source_reads: 0 });
	});

	test("rejects a cache entry with an invalid nested class declaration", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-invalid-class",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "python", normalized_ast);
		const path = fixture.cache_record_path("python");
		const stored_record = fixture._file_io.file(path).file_text();
		const malformed_record = stored_record.replace('"classes":[]', '"classes":[null]');
		fixture._file_io.file(path).write_text(malformed_record);
		cache.clean_unused_records();

		expect({
			cache_entry_present: cache.content(source_file, source_text).present(),
			cache_record_remains: fixture._file_io.file(path).path_exists(),
		}).toEqual({ cache_entry_present: false, cache_record_remains: false });
	});

	test("rejects cached fields without an explicit class-scope state", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-missing-class-scope",
		);
		const source_file = fixture.path("module.ts");
		const source_text = "class Example { value: string; }\n";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(source_file, source_text);
		const ast = ast_file.normalized();
		fixture.write(source_file, source_text);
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
		cache.write(source_file, source_text, ast);
		const path = fixture.cache_record_path("typescript");
		const stored_record = fixture._file_io.file(path).file_text();
		const malformed_record = stored_record.replace(/,"class_scope":(?:true|false)/u, "");
		fixture._file_io.file(path).write_text(malformed_record);

		expect(cache.content(source_file, source_text).present()).toBe(false);
	});

	test("rejects a cache entry with an invalid nested type declaration", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-invalid-type",
		);
		const source_file = fixture.path("module.py");
		const source_text = "value = 1\n";
		const ast_model = new AstModel("python");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "python", normalized_ast);
		const path = fixture.cache_record_path("python");
		const stored_record = fixture._file_io.file(path).file_text();
		const malformed_record = stored_record.replace('"type_declarations":[]', '"type_declarations":[null]');
		fixture._file_io.file(path).write_text(malformed_record);

		expect(cache.content(source_file, source_text).present()).toBe(false);
	});

	test("treats malformed nested type-member records as a cache miss", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-invalid-type-members",
		);
		const source_file = fixture.path("module.ts");
		const source_text = "export type Example = string;\n";
		const ast_model = new AstModel("typescript");
		const normalized_ast = ast_model.empty_ast_file();
		const cache = fixture.cache_for(source_file, source_text, "typescript", normalized_ast);
		const path = fixture.cache_record_path("typescript");
		const stored_record = fixture._file_io.file(path).file_text();
		const malformed_record = stored_record.replace('"type_members":[]', '"type_members":null');
		fixture._file_io.file(path).write_text(malformed_record);

		expect(cache.content(source_file, source_text).present()).toBe(false);
	});
});
