import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import ts from "typescript";

/** Responsibilities: _cycle graph_, _export results_. **/
export class CyclicNamedExportFixture {
	public readonly entry_file = "/project/index.ts";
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
		const cycle_file = "/project/cycle.ts";
		const source_files = new Map([
			[
				this.entry_file,
				ts.createSourceFile(
					this.entry_file,
					'export { Value } from "./cycle";\nexport { Value } from "./value";\n',
					ts.ScriptTarget.Latest,
					true,
				),
			],
			[cycle_file, ts.createSourceFile(cycle_file, 'export { Value } from "./index";\n', ts.ScriptTarget.Latest, true)],
			[
				this.value_file,
				ts.createSourceFile(this.value_file, "export const Value = 3;\n", ts.ScriptTarget.Latest, true),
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

	/** Responsibilities: _cyclic named export resolution_. **/
	public result(): { file: string; name: string } {
		return this._resolver.resolve({ file: this.entry_file, name: "Value" });
	}
}
