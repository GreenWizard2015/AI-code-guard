import type { ExternalImportedTypesAstAdapters } from "src/linting/test-support/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ExternalImportedTypesContract } from "src/shared_services_protocols";
import type { SourceFileStringSetCache } from "src/source_types";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _external module classification_, _imported type identification_. **/
export class ExternalImportedTypes implements ExternalImportedTypesContract {
	private readonly _imported_names: SourceFileStringSetCache;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _project module boundary_. **/
	private project_module(module_name: string): boolean {
		if (module_name.startsWith(".")) {
			return true;
		}
		return module_name.startsWith("src/");
	}

	/** Responsibilities: _matching imported binding_. **/
	private append_import_names(statement: ts.ImportDeclaration, external_names: Set<string>): void {
		const clause = statement.importClause;
		const module_specifier = statement.moduleSpecifier;
		if (clause === undefined || !this._expression_literals.is_string_literal(module_specifier)) {
			return;
		}
		if (this.project_module(module_specifier.text)) {
			return;
		}
		if (clause.name !== undefined) {
			external_names.add(clause.name.text);
		}
		this.append_import_bindings(clause, external_names);
	}

	/** Responsibilities: _import binding collection_. **/
	private append_import_bindings(clause: ts.ImportClause, imported_bindings: Set<string>): void {
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		if (this.append_namespace_import(bindings, imported_bindings)) {
			return;
		}
		this.append_named_imports(bindings, imported_bindings);
	}

	/** Responsibilities: _namespace import registration_. **/
	private append_namespace_import(bindings: ts.NamedImportBindings, namespace_aliases: Set<string>): boolean {
		if (!this._module_bindings.is_namespace_import(bindings)) {
			return false;
		}
		namespace_aliases.add(bindings.name.text);
		return true;
	}

	/** Responsibilities: _named import registration_. **/
	private append_named_imports(bindings: ts.NamedImportBindings, named_aliases: Set<string>): void {
		if (!this._module_bindings.is_named_imports(bindings)) {
			return;
		}
		for (const element of bindings.elements) {
			named_aliases.add(element.name.text);
		}
	}

	/** Responsibilities: _qualified type name removal_. **/
	private unqualified_type_name(type_name: ts.EntityName): ts.EntityName {
		let current_name = type_name;
		while (this._type_nodes.is_qualified_name(current_name)) {
			current_name = current_name.left;
		}
		return current_name;
	}

	/** Responsibilities: _external type cache initialization_. **/
	public constructor(ast_adapters: ExternalImportedTypesAstAdapters) {
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_bindings;
		this._type_nodes = ast_adapters.type_nodes;
		this._imported_names = new WeakMap<ts.SourceFile, ReadonlySet<string>>();
	}

	/** Responsibilities: _external contract import lookup_. **/
	public imports_external_name(source_file: ts.SourceFile, local_name: string): boolean {
		const cached = this._imported_names.get(source_file);
		if (cached !== undefined) {
			return cached.has(local_name);
		}
		const external_names = new Set<string>();
		for (const statement of source_file.statements) {
			if (this._module_bindings.is_import_declaration(statement)) {
				this.append_import_names(statement, external_names);
			}
		}
		this._imported_names.set(source_file, external_names);
		return external_names.has(local_name);
	}

	/** Responsibilities: _external contract type identification_. **/
	public external_contract_type(source_file: ts.SourceFile, type_node: ts.TypeNode): boolean {
		if (!this._type_nodes.is_type_reference(type_node)) {
			return false;
		}
		const type_name = this.unqualified_type_name(type_node.typeName);
		if (!this._expression_shape.is_identifier(type_name)) {
			return false;
		}
		return this.imports_external_name(source_file, type_name.text);
	}
}
