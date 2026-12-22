import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptPropertyTypeLookup } from "src/parser/references/identity/properties/type_script_property_type_lookup";
import type { TypeScriptImportedPropertyOwnerInput } from "src/parser/references/identity/properties/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _imported type property ownership_, _canonical property owner resolution_. **/
export class TypeScriptImportedPropertyOwner {
	private readonly _source_file: ts.SourceFile;
	private readonly _source_files: SourceFileResolverContract;
	private readonly _module_exports: TypeScriptModuleExportsContract;
	private readonly _owner_files: Map<string, string>;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _types: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _named declaration classification_. **/
	private is_owner_declaration(declaration: ts.Statement, declaration_name: string): boolean {
		if (this._callables.is_class_declaration(declaration)) {
			const name = declaration.name;
			return name !== undefined && name.text === declaration_name;
		}
		if (this._named.is_interface_declaration(declaration)) {
			return declaration.name.text === declaration_name;
		}
		if (this._named.is_type_alias(declaration)) {
			return declaration.name.text === declaration_name;
		}
		return false;
	}

	/** Responsibilities: _local declaration lookup_. **/
	private local_declaration(declaration_file: string, requested_name: string): TypeScriptModuleSymbolReference {
		if (!this._source_files.contains_source_file(declaration_file)) {
			return { file: "", name: "" };
		}
		const source = this._source_files.source_file(declaration_file);
		for (const statement of source.statements) {
			if (this.is_owner_declaration(statement, requested_name)) {
				return { file: declaration_file, name: requested_name };
			}
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _named import binding extraction_. **/
	private import_bindings(import_declaration: ts.Statement): readonly ts.ImportSpecifier[] {
		if (!this._module_bindings.is_import_declaration(import_declaration)) {
			return [];
		}
		if (!this._literals.is_string_literal(import_declaration.moduleSpecifier)) {
			return [];
		}
		const import_clause = import_declaration.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (bindings === undefined || !this._module_bindings.is_named_imports(bindings)) {
			return [];
		}
		return bindings.elements;
	}

	/** Responsibilities: _imported symbol name resolution_. **/
	private imported_name(binding: ts.ImportSpecifier): string {
		if (binding.propertyName !== undefined) {
			return binding.propertyName.text;
		}
		return binding.name.text;
	}

	/** Responsibilities: _import binding declaration_. **/
	private imported_binding_declaration(
		importer_file: string,
		import_declaration: ts.Statement,
		binding: ts.ImportSpecifier,
	): TypeScriptModuleSymbolReference {
		if (!this._module_bindings.is_import_declaration(import_declaration)) {
			return { file: "", name: "" };
		}
		if (!this._literals.is_string_literal(import_declaration.moduleSpecifier)) {
			return { file: "", name: "" };
		}
		const module_file = this._module_exports.module_symbol(importer_file, import_declaration.moduleSpecifier.text);
		if (!module_file) {
			return { file: "", name: "" };
		}
		const imported_name = this.imported_name(binding);
		const resolved = this._module_exports.resolve({ file: module_file, name: imported_name });
		if (resolved.file) {
			return resolved;
		}
		return { file: module_file, name: imported_name };
	}

	/** Responsibilities: _imported declaration lookup_. **/
	private imported_declaration(importer_file: string, local_binding_name: string): TypeScriptModuleSymbolReference {
		if (!this._source_files.contains_source_file(importer_file)) {
			return { file: "", name: "" };
		}
		const source = this._source_files.source_file(importer_file);
		for (const statement of source.statements) {
			for (const binding of this.import_bindings(statement)) {
				if (binding.name.text === local_binding_name) {
					return this.imported_binding_declaration(importer_file, statement, binding);
				}
			}
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _property owner declaration lookup_. **/
	private owner_declaration(requested_owner: string): TypeScriptModuleSymbolReference {
		const owner_file = this._owner_files.get(requested_owner);
		if (owner_file !== undefined) {
			return { file: owner_file, name: requested_owner };
		}
		return this.resolve_declaration(this._source_file.fileName, requested_owner);
	}

	/** Responsibilities: _property type declaration_. **/
	private property_type_name(declaration: TypeScriptModuleSymbolReference, property: string): string {
		const property_lookup = new TypeScriptPropertyTypeLookup({
			source_files: this._source_files,
			declaration_name: declaration.name,
			property_name: property,
			callables: this._callables,
			members: this._members,
			named: this._named,
			types: this._types,
		});
		return property_lookup.type_name(declaration.file);
	}

	/** Responsibilities: _property type owner_. **/
	private resolved_property_owner(declaration_file: string, type_name: string): string {
		const resolved = this.resolve_declaration(declaration_file, type_name);
		if (!resolved.name) {
			return type_name;
		}
		this._owner_files.set(resolved.name, resolved.file);
		return resolved.name;
	}

	/** Responsibilities: _imported property owner initialization_. **/
	public constructor(options: TypeScriptImportedPropertyOwnerInput) {
		this._source_file = options.source_file;
		this._source_files = options.source_files;
		this._callables = options.ast_adapters.declarations.callables;
		this._named = options.ast_adapters.declarations.named;
		this._members = options.ast_adapters.declarations.members;
		this._types = options.ast_adapters.module_analysis.type_nodes;
		this._module_bindings = options.ast_adapters.module_analysis.module_bindings;
		this._literals = options.ast_adapters.expressions.literals;
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: options.project_root,
			source_files: options.source_files,
			filesystem_fallback: false,
			source_io: options.source_io,
			path_adapter: options.path_adapter,
			typescript: options.ast_adapters.typescript,
		});
		this._module_exports = exports_context.module_exports();
		this._owner_files = new Map<string, string>();
	}

	/** Responsibilities: _imported declaration resolution_. **/
	public resolve_declaration(source_file: string, requested_symbol: string): TypeScriptModuleSymbolReference {
		const local = this.local_declaration(source_file, requested_symbol);
		if (local.file) {
			return local;
		}
		return this.imported_declaration(source_file, requested_symbol);
	}

	/** Responsibilities: _imported property owner resolution_. **/
	public property_owner(owner: string, property: string): string {
		const declaration = this.owner_declaration(owner);
		if (!declaration.file || !declaration.name) {
			return "";
		}
		const type_name = this.property_type_name(declaration, property);
		if (!type_name) {
			return "";
		}
		return this.resolved_property_owner(declaration.file, type_name);
	}
}
