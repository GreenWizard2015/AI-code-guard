import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import ts from "typescript";

/** Responsibilities: _duplicate exports_, _export choice_. **/
export class DuplicateNamedExportFixture {
	public readonly barrel_file = "/project/index.ts";
	public readonly value_file = "/project/value.ts";
	private readonly _resolver: TypeScriptModuleExportsContract;
	private readonly _map_cache: SourceFileMapCache;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _scenario construction_. **/
	public constructor(
		map_cache: SourceFileMapCache,
		path_adapter: NodePathAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._map_cache = map_cache;
		this._path_adapter = path_adapter;
		const missing_file = "/project/missing.ts";
		const source_files = new Map([
			[
				this.barrel_file,
				ts.createSourceFile(
					this.barrel_file,
					'export { Value } from "./missing";\nexport { Value } from "./value";\n',
					ts.ScriptTarget.Latest,
					true,
				),
			],
			[missing_file, ts.createSourceFile(missing_file, "export const Other = 1;\n", ts.ScriptTarget.Latest, true)],
			[
				this.value_file,
				ts.createSourceFile(this.value_file, "export const Value = 2;\n", ts.ScriptTarget.Latest, true),
			],
		]);
		const resolver_context = new TypeScriptModuleExportsContext({
			project_root: "/project",
			source_files: this._map_cache.for_map(source_files),
			filesystem_fallback: false,
			source_io: new InMemoryProjectSourceIO(new Map(), this._path_adapter),
			path_adapter: this._path_adapter,
			typescript,
		});
		this._resolver = resolver_context.module_exports();
	}

	/** Responsibilities: _duplicate named export resolution_. **/
	public result(): { file: string; name: string } {
		return this._resolver.resolve({ file: this.barrel_file, name: "Value" });
	}
}
