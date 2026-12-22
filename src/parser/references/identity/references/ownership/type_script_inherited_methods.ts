import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptInheritedMethodSearch } from "src/parser/references/identity/references/ownership/type_script_inherited_method_search";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { TypeScriptInheritedMethodsContract } from "src/type_script_reference_protocols";

/** Responsibilities: _inherited method lookup_, _method membership_. **/
export class TypeScriptInheritedMethods implements TypeScriptInheritedMethodsContract {
	private readonly _source_files: SourceFileResolverContract;
	private readonly _module_exports: TypeScriptModuleExportsContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _resolver initialization_. **/
	public constructor(
		source_files: SourceFileResolverContract,
		module_exports: TypeScriptModuleExportsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_files = source_files;
		this._module_exports = module_exports;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _inherited method file lookup_. **/
	public file(file: string, class_name: string, method: string): string {
		const search = new TypeScriptInheritedMethodSearch({
			file,
			class_name,
			method,
			source_files: this._source_files,
			module_exports: this._module_exports,
			ast_adapters: this._ast_adapters,
			seen: new Set<string>(),
		});
		return search.file();
	}

	/** Responsibilities: _inherited method membership_. **/
	public contains(file: string, class_name: string, method: string): boolean {
		return this.file(file, class_name, method).length > 0;
	}
}
