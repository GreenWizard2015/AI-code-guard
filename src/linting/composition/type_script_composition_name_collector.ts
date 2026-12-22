import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _local class-name collection_, _imported class-name collection_. **/
export class TypeScriptCompositionNameCollector {
	private readonly _source_file: ts.SourceFile;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _local class name registration_. **/
	private statement_class_names(class_statement: ts.Statement): Set<string> {
		const names = new Set<string>();
		const { callables, members } = this._ast_adapters.declarations;
		if (callables.is_class_declaration(class_statement)) {
			if (class_statement.name !== undefined) {
				names.add(class_statement.name.text);
			}
			return names;
		}
		if (!members.is_variable_statement(class_statement)) {
			return names;
		}
		for (const declaration of class_statement.declarationList.declarations) {
			if (declaration.initializer && callables.is_class_expression(declaration.initializer)) {
				names.add(declaration.name.getText(this._source_file));
			}
		}
		return names;
	}

	/** Responsibilities: _imported binding name registration_. **/
	private named_import_names(named_imports: ts.NamedImports): Set<string> {
		const names = new Set<string>();
		for (const item of named_imports.elements) {
			names.add(item.name.text);
		}
		return names;
	}

	/** Responsibilities: _import binding name registration_. **/
	private binding_names(bindings: ts.NamedImportBindings): Set<string> {
		if (this._module_bindings.is_named_imports(bindings)) {
			return this.named_import_names(bindings);
		}
		return new Set([bindings.name.text]);
	}

	/** Responsibilities: _import clause name registration_. **/
	private import_clause_names(clause: ts.ImportClause): Set<string> {
		const names = new Set<string>();
		if (clause.name !== undefined) {
			names.add(clause.name.text);
		}
		const bindings = clause.namedBindings;
		if (bindings !== undefined) {
			for (const name of this.binding_names(bindings)) {
				names.add(name);
			}
		}
		return names;
	}

	/** Responsibilities: _imported class name registration_. **/
	private imported_names_from(import_statement: ts.ImportDeclaration): Set<string> {
		const clause = import_statement.importClause;
		if (clause === undefined) {
			return new Set();
		}
		return this.import_clause_names(clause);
	}

	/** Responsibilities: _composition name collector initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._ast_adapters = ast_adapters;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
	}

	/** Responsibilities: _local class name collection_. **/
	public local_class_names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const statement of this._source_file.statements) {
			for (const name of this.statement_class_names(statement)) {
				names.add(name);
			}
		}
		return names;
	}

	/** Responsibilities: _imported class name collection_. **/
	public imported_names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const statement of this._source_file.statements) {
			if (this._module_bindings.is_import_declaration(statement)) {
				for (const name of this.imported_names_from(statement)) {
					names.add(name);
				}
			}
		}
		return names;
	}
}
