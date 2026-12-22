import type { AstNamespaceTypeImportsContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptPropertyModuleResolverContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _namespace module path resolution_, _qualified type key construction_. **/
export class AstNamespaceTypeImports implements AstNamespaceTypeImportsContract {
	private readonly _source: ts.SourceFile;
	private readonly _module_paths: TypeScriptPropertyModuleResolverContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _namespace import module resolution_. **/
	private imported_module(statement: ts.Statement, namespace: string): string {
		return this._typescript.module_import.import_declaration(statement).visit(
			(import_declaration) =>
				this._typescript.syntax.string_literal(import_declaration.moduleSpecifier).visit(
					(module_specifier) => {
						const import_clause = import_declaration.importClause;
						if (import_clause === undefined || import_clause.namedBindings === undefined) {
							return "";
						}
						const bindings = import_clause.namedBindings;
						return this._typescript.module_import.namespace_import(bindings).visit(
							(namespace_import) => {
								if (namespace_import.name.text === namespace) {
									return this._module_paths.module_symbol(this._source.fileName, module_specifier.text);
								}
								return "";
							},
							() => "",
						);
					},
					() => "",
				),
			() => "",
		);
	}

	/** Responsibilities: _initialization namespace type imports_. **/
	public constructor(
		source: ts.SourceFile,
		module_paths: TypeScriptPropertyModuleResolverContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source = source;
		this._module_paths = module_paths;
		this._typescript = typescript;
	}

	/** Responsibilities: _namespace module lookup_. **/
	public module(namespace: string): string {
		for (const statement of this._source.statements) {
			const module_file = this.imported_module(statement, namespace);
			if (module_file.length > 0) {
				return module_file;
			}
		}
		return "";
	}

	/** Responsibilities: _qualified namespace type key_. **/
	public key(name: string): string {
		const separator = name.indexOf(".");
		if (separator < 1) {
			return "";
		}
		const module = this.module(name.slice(0, separator));
		if (module.length === 0) {
			return "";
		}
		const resolved = this._module_paths.resolve({ file: module, name: name.slice(separator + 1) });
		if (resolved.file.length === 0) {
			return "";
		}
		return `${resolved.file}\u0000${resolved.name}`;
	}
}
