import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ImportedNamesContract } from "src/shared_services_protocols";
import type ts from "typescript";

/** Responsibilities: _imported name collection_, _import binding membership_. **/
export class ImportedNames implements ImportedNamesContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _aggregation local names named_. **/
	private append_named_bindings(names: Set<string>, bindings: ts.NamedImports): void {
		for (const element of bindings.elements) {
			names.add(element.name.text);
		}
	}

	/** Responsibilities: _aggregation default namespace named_. **/
	private append_import_clause(names: Set<string>, import_clause: ts.ImportClause): void {
		if (import_clause.name) {
			names.add(import_clause.name.text);
		}
		const bindings = import_clause.namedBindings;
		if (bindings !== undefined && this._module_bindings.is_named_imports(bindings)) {
			this.append_named_bindings(names, bindings);
		}
	}

	/** Responsibilities: _initialization source file usage_. **/
	public constructor(source_file: ts.SourceFile, module_bindings: ModuleBindingAdapterProtocol) {
		this._source_file = source_file;
		this._module_bindings = module_bindings;
	}

	/** Responsibilities: _collection local names introduced_. **/
	public collect(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const statement of this._source_file.statements) {
			if (this._module_bindings.is_import_declaration(statement) && statement.importClause !== undefined) {
				this.append_import_clause(names, statement.importClause);
			}
		}
		return names;
	}

	/** Responsibilities: _imported-name reporting_. **/
	public name(name: string): boolean {
		return this.collect().has(name);
	}
}
