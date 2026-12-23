import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptLocalImportBinding,
	TypeScriptLocalImportTableContract,
} from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _local import collection_, _binding lookup by name_. **/
export class TypeScriptLocalImportTable implements TypeScriptLocalImportTableContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _bindings: Map<string, TypeScriptLocalImportBinding[]>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _local binding insertion_. **/
	private append(local_name: string, binding: TypeScriptLocalImportBinding): void {
		const existing = this._bindings.get(local_name);
		if (existing === undefined) {
			this._bindings.set(local_name, [binding]);
			return;
		}
		existing.push(binding);
	}

	/** Responsibilities: _named import binding collection_. **/
	private collect_named_bindings(statement: ts.ImportDeclaration, named_bindings: ts.NamedImports): void {
		for (const binding of named_bindings.elements) {
			let imported_name = binding.name.text;
			if (binding.propertyName !== undefined) {
				imported_name = binding.propertyName.text;
			}
			this.append(binding.name.text, { statement, imported_name });
		}
	}

	/** Responsibilities: _import statement collection_. **/
	private collect_statement(statement: ts.Statement): void {
		this._typescript.module_import.import_declaration(statement).visit(
			(import_statement) => {
				const clause = import_statement.importClause;
				if (clause === undefined) {
					return;
				}
				if (clause.name !== undefined) {
					this.append(clause.name.text, { statement: import_statement, imported_name: "default" });
				}
				const named_bindings = clause.namedBindings;
				if (named_bindings !== undefined) {
					this._typescript.module_import.named_imports(named_bindings).visit(
						(imports) => this.collect_named_bindings(import_statement, imports),
						() => {
							// Ignore non-named import bindings.
						},
					);
				}
			},
			() => {
				// Ignore statements that are not import declarations.
			},
		);
	}

	/** Responsibilities: _local import table initialization_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._bindings = new Map<string, TypeScriptLocalImportBinding[]>();
		this._typescript = typescript;
	}

	/** Responsibilities: _source import collection_. **/
	public collect(): void {
		for (const statement of this._source_file.statements) {
			this.collect_statement(statement);
		}
	}

	/** Responsibilities: _named local binding lookup_. **/
	public bindings_for(name: string): readonly TypeScriptLocalImportBinding[] {
		const bindings = this._bindings.get(name);
		if (bindings === undefined) {
			return [];
		}
		return bindings;
	}
}
