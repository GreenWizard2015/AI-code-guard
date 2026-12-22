import { TypeScriptExportLookup } from "src/focused/module-resolution/exports/type_script_export_lookup";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleCache, TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import type {
	TypeScriptExportLinksContract,
	TypeScriptExportLookupOptions,
	TypeScriptModuleExportScopeContract,
} from "src/type_script_module_protocols";
import type { ModulePathResolverContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _named import resolution_, _export lookup coordination_. **/
export class TypeScriptExportLinksTable implements TypeScriptExportLinksContract {
	private readonly _resolver: TypeScriptModuleExportScopeContract;
	private readonly _module_paths: ModulePathResolverContract;
	private readonly _module_cache: TypeScriptModuleCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _export link table initialization_. **/
	public constructor(
		resolver: TypeScriptModuleExportScopeContract,
		module_paths: ModulePathResolverContract,
		module_cache: TypeScriptModuleCache,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._resolver = resolver;
		this._module_paths = module_paths;
		this._module_cache = module_cache;
		this._typescript = typescript;
	}

	/** Responsibilities: _indexed imported binding resolution_. **/
	public imported_binding_name(
		file: string,
		statement: ts.ImportDeclaration,
		imported_name: string,
		visited: Set<string>,
	): TypeScriptModuleSymbolReference {
		const module_specifier = statement.moduleSpecifier;
		return this._typescript.syntax.string_literal(module_specifier).visit(
			(specifier) => {
				const imported_file = this._module_paths.module_symbol(file, specifier.text);
				if (imported_file.length === 0) {
					return { file: "", name: "" };
				}
				return this._resolver.file_for({
					reference: { file: imported_file, name: imported_name },
					visited,
				});
			},
			() => ({ file: "", name: "" }),
		);
	}

	/** Responsibilities: _export target resolution_. **/
	public exported_target(
		file: string,
		source_file: ts.SourceFile,
		name: string,
		visited: Set<string>,
	): TypeScriptModuleSymbolReference {
		const options: TypeScriptExportLookupOptions = {
			file,
			source_file,
			name,
			visited,
			resolver: this._resolver,
			module_paths: this._module_paths,
			module_cache: this._module_cache,
			typescript: this._typescript,
		};
		const lookup = new TypeScriptExportLookup(options);
		const named = lookup.named_target();
		if (named.file.length > 0) {
			return named;
		}
		return lookup.star_target();
	}
}
