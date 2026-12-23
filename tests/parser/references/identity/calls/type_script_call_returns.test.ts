import { describe, expect, test } from "@jest/globals";
import { INSTANCE_PROPERTY_SIDE, STATIC_PROPERTY_SIDE } from "src/constants";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptCallReturns } from "src/parser/references/identity/calls/type_script_call_returns";
import { TypeScriptCallReturnAnalysis } from "src/parser/type_script_call_return_analysis";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("TypeScript call return owners", () => {
	test("preserves local factory return owners when reusing the file analysis", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service {}\nconst local_factory = (): Service => new Service();",
			ts.ScriptTarget.Latest,
			true,
		);
		const source_file_map_cache = new SourceFileMapCache();
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const path_adapter = new NodePathAdapter();
		const source_files = new Map<string, ts.SourceFile>();
		const call_returns = new TypeScriptCallReturns(
			{
				source_file: source,
				aliases: new Map<string, string>(),
				project_root: process.cwd(),
				path_adapter,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: new InMemoryProjectSourceIO(new Map(), path_adapter),
				call_return_analysis: new TypeScriptCallReturnAnalysis(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(call_returns.owner_for("local_factory", "", INSTANCE_PROPERTY_SIDE)).toBe("Service");
	});

	test("uses each class method's declared return owner and receiver side", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service { make(): Widget { return new Widget(); } static create(): Factory { return new Factory(); } }",
			ts.ScriptTarget.Latest,
			true,
		);
		const source_file_map_cache = new SourceFileMapCache();
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const path_adapter = new NodePathAdapter();
		const source_files = new Map<string, ts.SourceFile>();
		const call_returns = new TypeScriptCallReturns(
			{
				source_file: source,
				aliases: new Map<string, string>(),
				project_root: process.cwd(),
				path_adapter,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: new InMemoryProjectSourceIO(new Map(), path_adapter),
				call_return_analysis: new TypeScriptCallReturnAnalysis(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect({
			instance_owner: call_returns.owner_for("make", "Service", INSTANCE_PROPERTY_SIDE),
			static_owner: call_returns.owner_for("create", "Service", STATIC_PROPERTY_SIDE),
		}).toEqual({ instance_owner: "Widget", static_owner: "Factory" });
	});
});
