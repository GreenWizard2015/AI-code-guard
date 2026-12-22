import { TYPESCRIPT_CACHE_OWNER, TYPESCRIPT_JSX_SOURCE_KIND } from "src/constants";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleSource } from "src/focused/type_module_resolution/type_script_module_source";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type {
	TypeScriptSourceKind,
	TypeScriptWorkerSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModulePathCatalogContract,
	TypeScriptModuleSourceContract,
} from "src/type_script_module_protocols";
import type { TypeScriptModuleResolutionContract } from "src/type_script_module_protocols";
import type { TypeScriptModulePathCatalogOptions } from "src/types";
import type ts from "typescript";

/** Responsibilities: _module candidate generation_, _source file loading_. **/
export class TypeScriptModulePathCatalog implements TypeScriptModulePathCatalogContract {
	private readonly _project_root: string;
	private readonly _runtime_source_extensions: Map<string, readonly string[]>;
	private readonly _source_extensions: readonly string[];
	private readonly _runtime_extensions: ReadonlySet<string>;
	private readonly _shared_source_files: SourceFileResolverContract;
	private readonly _filesystem_fallback: boolean;
	private readonly _loaded_source_files: Map<string, ts.SourceFile>;
	private readonly _module_sources: Map<string, TypeScriptModuleSourceContract>;
	private readonly _resolution: TypeScriptModuleResolutionContract;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _source_files: TypeScriptWorkerSourceFileAdapterProtocol;

	/** Responsibilities: _module candidate path generation_. **/
	private candidates(base: string): string[] {
		const runtime_extension = this._path_adapter.extname(base);
		const source_extensions = this._runtime_source_extensions.get(runtime_extension);
		if (source_extensions !== undefined) {
			const source_base = base.slice(0, -runtime_extension.length);
			return [
				...source_extensions.map((extension) => `${source_base}${extension}`),
				...source_extensions.map((extension) => this._path_adapter.resolve(source_base, `index${extension}`)),
				base,
			];
		}
		return [
			base,
			...this._source_extensions.map((extension) => `${base}${extension}`),
			...this._source_extensions.map((extension) => this._path_adapter.resolve(base, `index${extension}`)),
		];
	}

	/** Responsibilities: _module path catalog initialization_. **/
	public constructor(options: TypeScriptModulePathCatalogOptions) {
		this._project_root = options.project_root;
		this._runtime_source_extensions = new Map<string, readonly string[]>([
			[".js", [".ts", ".tsx", ".d.ts"]],
			[".mjs", [".mts", ".d.mts"]],
			[".cjs", [".cts", ".d.cts"]],
		]);
		this._source_extensions = [".ts", ".tsx", ".mts", ".cts"];
		this._runtime_extensions = new Set([".js", ".mjs", ".cjs"]);
		this._shared_source_files = options.shared_source_files;
		this._filesystem_fallback = options.filesystem_fallback;
		this._loaded_source_files = new Map<string, ts.SourceFile>();
		this._module_sources = new Map<string, TypeScriptModuleSourceContract>();
		this._resolution = options.resolution;
		this._source_io = options.source_io;
		this._path_adapter = options.path_adapter;
		this._source_files = options.source_files;
	}

	/** Responsibilities: _module source access_. **/
	public source(file: string): TypeScriptModuleSourceContract {
		const cached = this._module_sources.get(file);
		if (cached !== undefined) {
			return cached;
		}
		let source_kind: TypeScriptSourceKind = TYPESCRIPT_CACHE_OWNER;
		if (this._path_adapter.extname(file) === ".tsx") {
			source_kind = TYPESCRIPT_JSX_SOURCE_KIND;
		}
		const source = new TypeScriptModuleSource({
			file,
			runtime_module: this._runtime_extensions.has(this._path_adapter.extname(file)),
			shared_source_files: this._shared_source_files,
			filesystem_fallback: this._filesystem_fallback,
			loaded_source_files: this._loaded_source_files,
			source_io: this._source_io,
			source_files: this._source_files,
			source_kind,
		});
		this._module_sources.set(file, source);
		return source;
	}

	/** Responsibilities: _module candidate resolution_. **/
	public symbol(base: string): string {
		for (const candidate of this.candidates(base)) {
			const source = this.source(candidate);
			if (source.available()) {
				return candidate;
			}
		}
		return "";
	}

	/** Responsibilities: _source policy cache identity_. **/
	public policy_key(): string {
		return this._resolution.policy_key(this._filesystem_fallback);
	}

	/** Responsibilities: _module base path generation_. **/
	public bases(importer_file: string, module_name: string): string[] {
		if (module_name.startsWith(".")) {
			return [this._path_adapter.resolve(this._path_adapter.dirname(importer_file), module_name)];
		}
		return [
			...this._resolution.non_relative_bases(module_name),
			this._path_adapter.resolve(this._project_root, "src", module_name),
		];
	}
}
