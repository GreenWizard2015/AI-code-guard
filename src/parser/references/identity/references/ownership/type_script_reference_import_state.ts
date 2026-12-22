import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type { TypeScriptReferenceImportStateOptions } from "src/parser/references/identity/references/ownership/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { CallableReferenceIdentity } from "src/types";
import ts from "typescript";

/** Responsibilities: _imported callable binding collection_, _local alias indexing_. **/
export class TypeScriptReferenceImportState {
	private readonly _source_file: ts.SourceFile;
	private readonly _module_exports: TypeScriptModuleResolverContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _import_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _function import binding_. **/
	private append_function_binding(
		element: ts.ImportSpecifier,
		imported_file: string,
		binding_resolver: TypeScriptModuleResolverContract,
		binding_identities: Map<string, CallableReferenceIdentity>,
	): void {
		let exported_name = element.name.text;
		if (element.propertyName !== undefined) {
			exported_name = element.propertyName.text;
		}
		const resolved = binding_resolver.resolve({ file: imported_file, name: exported_name });
		let target_file = imported_file;
		let target_name = exported_name;
		if (resolved.file.length > 0) {
			target_file = resolved.file;
		}
		if (resolved.name.length > 0) {
			target_name = resolved.name;
		}
		binding_identities.set(element.name.text, { name: target_name, target_file: target_file });
	}

	/** Responsibilities: _named import bindings_. **/
	private named_imports(import_declaration: ts.Statement): readonly ts.ImportSpecifier[] {
		if (!this._module_bindings.is_import_declaration(import_declaration)) {
			return [];
		}
		const import_clause = import_declaration.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (bindings === undefined) {
			return [];
		}
		if (bindings.kind !== ts.SyntaxKind.NamedImports) {
			return [];
		}
		return bindings.elements;
	}

	/** Responsibilities: _imported module file_. **/
	private imported_file(module_statement: ts.Statement, file_resolver: TypeScriptModuleResolverContract): string {
		if (!this._module_bindings.is_import_declaration(module_statement)) {
			return "";
		}
		const import_declaration = module_statement;
		if (!this._import_literals.is_string_literal(import_declaration.moduleSpecifier)) {
			return "";
		}
		return file_resolver.module_symbol(this._source_file.fileName, import_declaration.moduleSpecifier.text);
	}

	/** Responsibilities: _function import statement_. **/
	private append_function_statement(
		function_statement: ts.Statement,
		statement_resolver: TypeScriptModuleResolverContract,
		statement_identities: Map<string, CallableReferenceIdentity>,
	): void {
		const imported_file = this.imported_file(function_statement, statement_resolver);
		if (imported_file.length === 0) {
			return;
		}
		for (const element of this.named_imports(function_statement)) {
			this.append_function_binding(element, imported_file, statement_resolver, statement_identities);
		}
	}

	/** Responsibilities: _local import alias binding_. **/
	private local_binding_name(imported_file: string, element: ts.ImportSpecifier): string {
		let imported_name = element.name.text;
		if (element.propertyName !== undefined) {
			imported_name = element.propertyName.text;
		}
		const resolved = this._module_exports.resolve({ file: imported_file, name: imported_name });
		if (resolved.name.length > 0) {
			return resolved.name;
		}
		return imported_name;
	}

	/** Responsibilities: _local import alias binding_. **/
	private append_local_binding(local_statement: ts.Statement, aliases: Map<string, string>): void {
		const imported_file = this.imported_file(local_statement, this._module_exports);
		if (imported_file.length === 0) {
			return;
		}
		for (const element of this.named_imports(local_statement)) {
			aliases.set(element.name.text, this.local_binding_name(imported_file, element));
		}
	}

	/** Responsibilities: _import state source setup_. **/
	public constructor(options: TypeScriptReferenceImportStateOptions) {
		this._source_file = options.source_file;
		this._module_bindings = options.module_bindings;
		this._import_literals = options.import_literals;
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: options.project_root,
			source_files: options.source_files,
			filesystem_fallback: false,
			source_io: options.source_io,
			path_adapter: options.path_adapter,
			typescript: options.ast_adapters.typescript,
		});
		this._module_exports = exports_context.module_exports();
	}

	/** Responsibilities: _imported function file mapping_. **/
	public append_function_files(output_identities: Map<string, CallableReferenceIdentity>): void {
		for (const statement of this._source_file.statements) {
			this.append_function_statement(statement, this._module_exports, output_identities);
		}
	}

	/** Responsibilities: _local import alias mapping_. **/
	public append_local_aliases(aliases: Map<string, string>): void {
		for (const statement of this._source_file.statements) {
			this.append_local_binding(statement, aliases);
		}
	}
}
