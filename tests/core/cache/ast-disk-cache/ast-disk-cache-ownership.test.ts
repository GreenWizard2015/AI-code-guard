import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { AstDiskCache } from "src/core/cache/ast-disk-cache/ast_disk_cache";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { StaticProjectIdentity } from "tests/core/cache/ast-disk-cache/static-project-identity";

describe("AstDiskCache ownership", () => {
	test("preserves type member maps across cache reloads", () => {
		const fixture = {
			model: new AstModel("typescript"),
			root: "/virtual/type-members-cache",
			file_io: new InMemoryFileIO(),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		};
		const source_file = join(fixture.root, "module.ts");
		const source_text = "export interface Contract { run(): void; }\n";
		fixture.file_io.seed_files(new Map([[source_file, source_text]]));
		const empty_ast = fixture.model.empty_ast_file();
		const ast = {
			...empty_ast,
			references: {
				...empty_ast.references,
				type_members: new Map([["Contract", new Map([["run", "method"]])]]),
			},
		};
		const cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "typescript-project",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		cache.write(source_file, source_text, ast);
		const restarted_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "typescript-project",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		const members = restarted_cache.content(source_file, source_text).value().references.type_members.get("Contract");

		expect(new Map(members)).toEqual(new Map([["run", "method"]]));
	});

	test("does not reuse normalized AST across project identities", () => {
		const fixture = {
			model: new AstModel("typescript"),
			root: "/virtual/project-cache",
			file_io: new InMemoryFileIO(),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		};
		const source_file = join(fixture.root, "module.ts");
		const source_text = "export const value = 1;\n";
		fixture.file_io.seed_files(new Map([[source_file, source_text]]));
		const ast = fixture.model.empty_ast_file();
		const first_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "project-a",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		first_cache.write(source_file, source_text, ast);
		const changed_project_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "project-b",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});

		expect(changed_project_cache.content(source_file, source_text).present()).toBe(false);
	});

	test("keeps Python and TypeScript cache owners independent", () => {
		const fixture = {
			model: new AstModel("python"),
			root: "/virtual/cache-owners",
			file_io: new InMemoryFileIO(),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		};
		const source_file = join(fixture.root, "module.py");
		const source_text = "value = 1\n";
		fixture.file_io.seed_files(new Map([[source_file, source_text]]));
		const python_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "python",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		const typescript_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "typescript-project",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		python_cache.write(source_file, source_text, fixture.model.empty_ast_file());
		typescript_cache.clean_unused_records();
		const python_entry = python_cache.content(source_file, source_text);
		const python_directory = join(fixture.root, ".ai-code-guard", "cache", "ast", "python");

		expect(fixture.file_io.list_files(python_directory)).toHaveLength(1);
		expect(python_entry.present()).toBe(true);
	});

	test("keeps TypeScript and Python cache owners independent in reverse order", () => {
		const fixture = {
			model: new AstModel("typescript"),
			root: "/virtual/cache-owners-reverse",
			file_io: new InMemoryFileIO(),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		};
		const source_file = join(fixture.root, "module.ts");
		const source_text = "export const value = 1;\n";
		fixture.file_io.seed_files(new Map([[source_file, source_text]]));
		const typescript_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "typescript-project",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		const python_cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "python",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		typescript_cache.write(source_file, source_text, fixture.model.empty_ast_file());
		python_cache.clean_unused_records();
		const typescript_entry = typescript_cache.content(source_file, source_text);
		const typescript_directory = join(fixture.root, ".ai-code-guard", "cache", "ast", "typescript");

		expect(fixture.file_io.list_files(typescript_directory)).toHaveLength(1);
		expect(typescript_entry.present()).toBe(true);
	});

	test("removes in-memory cache records after their source disappears", () => {
		const fixture = {
			model: new AstModel("typescript"),
			root: "/virtual/stale-cache-source",
			file_io: new InMemoryFileIO(),
			path_adapter: new NodePathAdapter(),
			crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
		};
		const source_file = join(fixture.root, "module.ts");
		const source_text = "export const value = 1;\n";
		fixture.file_io.seed_files(new Map([[source_file, source_text]]));
		const cache = new AstDiskCache({
			repo_root: fixture.root,
			project_identity: "project-a",
			analysis_identity: new StaticProjectIdentity(),
			cache_owner: "typescript",
			file_io: fixture.file_io,
			path_adapter: fixture.path_adapter,
			crypto_adapter: fixture.crypto_adapter,
			unique_token_adapter: fixture.unique_token_adapter,
		});
		cache.write(source_file, source_text, fixture.model.empty_ast_file());
		const cache_directory = join(fixture.root, ".ai-code-guard", "cache", "ast", "typescript");
		fixture.file_io.file(source_file).remove_file();
		cache.clean_unused_records();

		expect(fixture.file_io.list_files(cache_directory)).toHaveLength(0);
	});
});
