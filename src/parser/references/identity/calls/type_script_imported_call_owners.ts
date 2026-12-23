import { TypeScriptModuleExports } from "src/parser/analysis/module-resolution/type_script_module_exports";
import type { ModuleExportsOptions } from "src/parser/analysis/module-resolution/types";
import type { TypeScriptImportedCallOwnersOptions } from "src/parser/references/identity/calls/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportLookupContract } from "src/type_script_module_protocols";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptImportedCallOwnersContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _external owners_, _owner identity_. **/
export class TypeScriptImportedCallOwners implements TypeScriptImportedCallOwnersContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _script_module_exports: TypeScriptModuleExportLookupContract;
	private readonly _call_return_analysis: TypeScriptCallReturnAnalysisContract;
	private readonly _owners: Map<string, string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _resolution owner imported callable_. **/
	private imported_call_owner(exported_module: string, exported_name: string): string {
		const declarations = this._script_module_exports.resolved_exported_declaration(exported_module, exported_name);
		for (const declaration of declarations) {
			const owner = this._typescript.callable_declaration.function_declaration(declaration).visit(
				(function_declaration) => this.return_type_owner(function_declaration),
				() =>
					this._typescript.member_declaration.variable_declaration(declaration).visit(
						(variable_declaration) => this.exported_variable_owner(variable_declaration),
						() => "",
					),
			);
			if (owner.length > 0) {
				return owner;
			}
		}
		return "";
	}

	/** Responsibilities: _resolution exported callable owner_. **/
	/** Responsibilities: _resolution variable callable owner_. **/
	private exported_variable_owner(declaration: ts.VariableDeclaration): string {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return "";
		}
		return this._typescript.expression_construction.arrow_function(initializer).visit(
			(arrow) => this.return_type_owner(arrow),
			() =>
				this._typescript.callable_declaration.function_expression(initializer).visit(
					(expression) => this.return_type_owner(expression),
					() => "",
				),
		);
	}

	/** Responsibilities: _declared callable result type_. **/
	private return_type_owner(declaration: ts.SignatureDeclaration): string {
		const type = declaration.type;
		if (type === undefined) {
			return "";
		}
		return this._call_return_analysis.reference_owner(type);
	}

	/** Responsibilities: _resolution owners named bindings_. **/
	private imported_binding_owner(binding_module: string, binding: ts.ImportSpecifier): string {
		const property_name = binding.propertyName;
		let exported_name = binding.name.text;
		if (property_name !== undefined) {
			exported_name = property_name.text;
		}
		return this.imported_call_owner(binding_module, exported_name);
	}

	/** Responsibilities: _aggregation owner mappings named_. **/
	private append_imported_bindings(bindings: ts.NamedImports, import_module: string): void {
		for (const binding of bindings.elements) {
			const owner = this.imported_binding_owner(import_module, binding);
			if (owner) {
				this._owners.set(binding.name.text, owner);
			}
		}
	}

	/** Responsibilities: _collection imported callable owner_. **/
	private collect_imported_calls(): void {
		for (const statement of this._source_file.statements) {
			const bindings = this._script_module_exports.named_imports(statement);
			const file = this._script_module_exports.imported_file(this._source_file, statement);
			if (bindings.length === 0) {
				continue;
			}
			if (!file) {
				continue;
			}
			const first_binding = bindings.at(0);
			if (first_binding === undefined) {
				continue;
			}
			this.append_imported_bindings(first_binding, file);
		}
	}

	/** Responsibilities: _initialization source import resolvers_. **/
	public constructor(options: TypeScriptImportedCallOwnersOptions) {
		const { source_file, project_root, source_files, source_io, call_return_analysis, path_adapter, ast_adapters } =
			options;
		this._owners = new Map<string, string>();
		this._typescript = ast_adapters.typescript;
		this._source_file = source_file;
		this._call_return_analysis = call_return_analysis;
		const module_options: ModuleExportsOptions = {
			project_root,
			source_files,
			filesystem_fallback: false,
			source_io,
			path_adapter,
			ast_adapters,
		};
		this._script_module_exports = new TypeScriptModuleExports(module_options);
	}

	/** Responsibilities: _output resolution imported callable_. **/
	public collect(): ReadonlyMap<string, string> {
		this.collect_imported_calls();
		return this._owners;
	}

	/** Responsibilities: _aggregation resolution imported owners_. **/
	public append_to(owners: Map<string, string>): void {
		for (const [name, owner] of this.collect()) {
			owners.set(name, owner);
		}
	}
}
