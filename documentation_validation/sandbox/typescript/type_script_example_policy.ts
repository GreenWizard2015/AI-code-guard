import { TYPESCRIPT_FORBIDDEN_GLOBAL_NAMES } from "documentation_validation/constants";
import type { TypeScriptExampleModuleCatalogContract } from "documentation_validation/protocols";
import { TypeScriptModuleImportPolicy } from "documentation_validation/sandbox/typescript/execution/type_script_module_import_policy";
import { TypeScriptRuntimeCapabilityPolicy } from "documentation_validation/sandbox/typescript/execution/type_script_runtime_capability_policy";
import { TypeScriptReflectionPolicy } from "documentation_validation/sandbox/typescript/type_script_reflection_policy";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TYPESCRIPT_CACHE_OWNER, TYPESCRIPT_JSX_SOURCE_KIND } from "src/constants";
import type { TypeScriptSourceKind } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _TypeScript policy composition_, _source diagnostic aggregation_. **/
export class TypeScriptExamplePolicy {
	private readonly _source_files: ReadonlyMap<string, string>;
	private readonly _module_catalog: TypeScriptExampleModuleCatalogContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _source_files_adapter: TypeScriptSourceFileAdapterProtocol;

	/** Responsibilities: _TypeScript example policy setup_. **/
	public constructor(
		source_files: ReadonlyMap<string, string>,
		module_catalog: TypeScriptExampleModuleCatalogContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_files = source_files;
		this._module_catalog = module_catalog;
		this._ast_adapters = ast_adapters;
		this._source_files_adapter = ast_adapters.compiler.source_files;
	}

	/** Responsibilities: _single source safety diagnostics_. **/
	public file_issues(path: string, text: string): string[] {
		let source_kind: TypeScriptSourceKind = TYPESCRIPT_CACHE_OWNER;
		if (path.endsWith(".tsx")) {
			source_kind = TYPESCRIPT_JSX_SOURCE_KIND;
		}
		const source = this._source_files_adapter.source_file(path, text, true, source_kind);
		const imports = new TypeScriptModuleImportPolicy(this._module_catalog, path, source, this._ast_adapters);
		const reflection = new TypeScriptReflectionPolicy(path, source, this._ast_adapters);
		const runtime = new TypeScriptRuntimeCapabilityPolicy(
			path,
			source,
			TYPESCRIPT_FORBIDDEN_GLOBAL_NAMES,
			this._ast_adapters,
		);
		return [...imports.issues(), ...reflection.issues(), ...runtime.issues()];
	}

	/** Responsibilities: _project source safety diagnostics_. **/
	public issues(): string[] {
		const issues: string[] = [];
		for (const [path, text] of this._source_files) {
			issues.push(...this.file_issues(path, text));
		}
		return [...new Set(issues)];
	}
}
