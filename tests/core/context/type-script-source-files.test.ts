import { describe, expect, test } from "@jest/globals";
import { TypeScriptSourceFiles } from "src/core/context/type_script_source_files";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import ts from "typescript";

describe("TypeScript source file collection", () => {
	test("parses TypeScript and TSX inputs with their proper script kinds", () => {
		const files = new TypeScriptSourceFiles(
			["src/main.ts", "src/view.tsx"],
			new Map([
				["src/main.ts", "export const main = 1;"],
				["src/view.tsx", "export const view = <section />;"],
			]),
			new TypeScriptSourceFileCache(),
			new NodePathAdapter(),
		);
		const source_files = files.source_files();
		const main_source = source_files.get("src/main.ts");
		const view_source = source_files.get("src/view.tsx");
		let main_statement_count = 0;
		let view_statement_count = 0;
		if (main_source !== undefined) {
			main_statement_count = main_source.statements.length;
		}
		if (view_source !== undefined) {
			view_statement_count = view_source.statements.length;
		}
		expect({
			main_statements: main_statement_count,
			view_statements: view_statement_count,
		}).toEqual({
			main_statements: 1,
			view_statements: 1,
		});
	});

	test("parses module and CommonJS TypeScript extensions", () => {
		const files = new TypeScriptSourceFiles(
			["src/worker.mts", "src/worker.cts"],
			new Map([
				["src/worker.mts", "export const worker = 1;"],
				["src/worker.cts", "export const worker = 1;"],
			]),
			new TypeScriptSourceFileCache(),
			new NodePathAdapter(),
		);
		const source_files = files.source_files();
		const module_source = source_files.get("src/worker.mts");
		const commonjs_source = source_files.get("src/worker.cts");
		let module_statement_count = 0;
		let commonjs_statement_count = 0;
		if (module_source !== undefined) {
			module_statement_count = module_source.statements.length;
		}
		if (commonjs_source !== undefined) {
			commonjs_statement_count = commonjs_source.statements.length;
		}

		expect({
			module_statement_count,
			commonjs_statement_count,
		}).toEqual({
			module_statement_count: 1,
			commonjs_statement_count: 1,
		});
	});

	test("omits paths with unsupported extensions", () => {
		const files = new TypeScriptSourceFiles(
			["src/main.ts", "src/data.json"],
			new Map([
				["src/main.ts", "export const main = 1;"],
				["src/data.json", "{}"],
			]),
			new TypeScriptSourceFileCache(),
			new NodePathAdapter(),
		);
		expect([...files.source_files().keys()]).toEqual(["src/main.ts"]);
	});

	test("reparses only the file whose text changed in a new source snapshot", () => {
		const first_file = "/project/first.ts";
		const second_file = "/project/second.ts";
		const source_file_cache = new TypeScriptSourceFileCache(1_000);
		const initial_source_files = new TypeScriptSourceFiles(
			[first_file, second_file],
			new Map([
				[first_file, "export const first = 1;"],
				[second_file, "export const second = 1;"],
			]),
			source_file_cache,
			new NodePathAdapter(),
		);
		const initial = initial_source_files.source_files();
		const initial_parse_total = source_file_cache.parsed_file_total();
		const changed_source_files = new TypeScriptSourceFiles(
			[first_file, second_file],
			new Map([
				[first_file, "export const first = 2;"],
				[second_file, "export const second = 1;"],
			]),
			source_file_cache,
			new NodePathAdapter(),
		);
		const changed = changed_source_files.source_files();

		expect({
			changed_file_ast_reused: changed.get(first_file) === initial.get(first_file),
			unchanged_file_ast_reused: changed.get(second_file) === initial.get(second_file),
			changed_snapshot_parse_count: source_file_cache.parsed_file_total() - initial_parse_total,
		}).toEqual({
			changed_file_ast_reused: false,
			unchanged_file_ast_reused: true,
			changed_snapshot_parse_count: 1,
		});
	});

	test("reuses every parsed AST for an identical source snapshot", () => {
		const file = "/project/repeated.ts";
		const text = "export const repeated = true;";
		const source_file_cache = new TypeScriptSourceFileCache();
		const initial_source_files = new TypeScriptSourceFiles(
			[file],
			new Map([[file, text]]),
			source_file_cache,
			new NodePathAdapter(),
		);
		const repeated_source_files = new TypeScriptSourceFiles(
			[file],
			new Map([[file, text]]),
			source_file_cache,
			new NodePathAdapter(),
		);
		const initial = initial_source_files.source_files();
		const repeated = repeated_source_files.source_files();

		expect(repeated.get(file) === initial.get(file)).toBe(true);
	});

	test("keeps empty-file entries within the cache entry limit", () => {
		const source_file_cache = new TypeScriptSourceFileCache(100, 1);
		const first = source_file_cache.source_file({
			file: "/project/first.ts",
			text: "",
			script_kind: ts.ScriptKind.TS,
		});
		source_file_cache.source_file({ file: "/project/second.ts", text: "", script_kind: ts.ScriptKind.TS });
		const first_again = source_file_cache.source_file({
			file: "/project/first.ts",
			text: "",
			script_kind: ts.ScriptKind.TS,
		});

		expect({
			reused: first_again === first,
			parse_count: source_file_cache.parsed_file_total(),
		}).toEqual({
			reused: false,
			parse_count: 3,
		});
	});

	test("reparses a path when its ScriptKind changes", () => {
		const source_file_cache = new TypeScriptSourceFileCache(100);
		const source_file = source_file_cache.source_file({
			file: "/project/view.tsx",
			text: "const value = 1;",
			script_kind: ts.ScriptKind.TS,
		});
		const tsx_source_file = source_file_cache.source_file({
			file: "/project/view.tsx",
			text: "const value = 1;",
			script_kind: ts.ScriptKind.TSX,
		});

		expect({
			same_ast: tsx_source_file === source_file,
			parse_count: source_file_cache.parsed_file_total(),
		}).toEqual({
			same_ast: false,
			parse_count: 2,
		});
	});
});
