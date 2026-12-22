import { ANONYMOUS_CLASS_NAME, TYPESCRIPT_LANGUAGE } from "src/constants";
import type { TypeScriptConstructorDependenciesContract } from "src/contracts/protocols/composition_protocols";
import type { LocalImport } from "src/contracts/types/composition_types";
import { TypeScriptCompositionNameCollector } from "src/linting/composition/type_script_composition_name_collector";
import { TypeScriptConstructorDependencies } from "src/linting/composition/type_script_constructor_dependencies";
import type { TypeScriptCompositionModelOptions } from "src/linting/composition/types";
import type { CodeClass, ImportedSymbol } from "src/model_types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _class dependency extraction_, _imported class resolution_. **/
export class TypeScriptCompositionModel {
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _export_resolver: TypeScriptModuleExportsContract;
	private readonly _dependency_collector: TypeScriptConstructorDependenciesContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _collection classes statement_. **/
	private classes_from_statement(statement: ts.Statement): CodeClass[] {
		return this._typescript_adapters.declaration_structure.class_declaration(statement).visit(
			(declaration) => [this.create_class(declaration, ANONYMOUS_CLASS_NAME)],
			() =>
				this._typescript_adapters.member_declaration.variable_statement(statement).visit(
					(variable_statement) =>
						variable_statement.declarationList.declarations.flatMap((declaration) =>
							this.class_from_declaration(declaration),
						),
					() => [],
				),
		);
	}

	/** Responsibilities: _collection class variable declaration_. **/
	private class_from_declaration(declaration: ts.VariableDeclaration): CodeClass[] {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return [];
		}
		return this._typescript_adapters.declaration_structure.class_expression(initializer).visit(
			(class_expression) => [this.create_class(class_expression, declaration.name.getText(this._source_file))],
			() => [],
		);
	}

	/** Responsibilities: _construction class composition record_. **/
	private create_class(node: ts.ClassLikeDeclaration, fallback_name: string): CodeClass {
		let name = fallback_name;
		this._typescript_adapters.declaration_structure.class_declaration(node).visit(
			(declaration) => {
				if (declaration.name !== undefined) {
					name = declaration.name.text;
				}
			},
			() => undefined,
		);
		return {
			key: `${this._file}:${name}`,
			file: this._file,
			line: this._source_file.getLineAndCharacterOfPosition(node.getStart(this._source_file)).line,
			name,
			dependencies: this.property_dependencies(node),
			language: TYPESCRIPT_LANGUAGE,
		};
	}

	/** Responsibilities: _class property dependencies collection_. **/
	private property_dependencies(node: ts.ClassLikeDeclaration): string[] {
		const dependencies: string[] = [];
		for (const member of node.members) {
			this._typescript_adapters.member_declaration.property_declaration(member).visit(
				(property) => {
					if (property.initializer) {
						dependencies.push(...this._dependency_collector.collect_new_expressions(property.initializer));
					}
				},
				() => undefined,
			);
		}
		dependencies.push(...this._dependency_collector.constructor_dependencies(node));
		return dependencies;
	}

	/** Responsibilities: _resolution local imports statement_. **/
	private local_import(resolvable_import: ts.ImportDeclaration): LocalImport[] {
		const clause = resolvable_import.importClause;
		if (clause === undefined) {
			return [];
		}
		const file = this.local_import_file(resolvable_import);
		if (!file) {
			return [];
		}
		return [{ clause, file }];
	}

	/** Responsibilities: _resolution local import file_. **/
	private local_import_file(node: ts.ImportDeclaration): string {
		return this._typescript_adapters.syntax.string_literal(node.moduleSpecifier).visit(
			(specifier) => this._export_resolver.module_symbol(this._file, specifier.text),
			() => "",
		);
	}

	/** Responsibilities: _import addition resolution_. **/
	private add_import(composition_import: ts.ImportDeclaration, imports: Map<string, ImportedSymbol>): void {
		for (const resolved of this.local_import(composition_import)) {
			const { clause, file: imported_file } = resolved;
			if (clause.name) {
				imports.set(clause.name.text, this.imported_symbol(imported_file, "default"));
			}
			this.add_named_imports(clause, imported_file, imports);
		}
	}

	/** Responsibilities: _imported symbol resolution_. **/
	private imported_symbol(imported_file: string, imported_name: string): ImportedSymbol {
		const resolved = this._export_resolver.resolve({ file: imported_file, name: imported_name });
		if (resolved.file.length > 0) {
			return { file: resolved.file, name: resolved.name };
		}
		return { file: imported_file, name: imported_name };
	}

	/** Responsibilities: _aggregation named imports clause_. **/
	private add_named_imports(
		clause: ts.ImportClause,
		imported_file: string,
		imports: Map<string, ImportedSymbol>,
	): void {
		const named_bindings = clause.namedBindings;
		if (named_bindings === undefined) {
			return;
		}
		this._typescript_adapters.module_import.named_imports(named_bindings).visit(
			(named_imports) => {
				for (const item of named_imports.elements) {
					let imported_name = item.name.text;
					if (item.propertyName !== undefined) {
						imported_name = item.propertyName.text;
					}
					imports.set(item.name.text, this.imported_symbol(imported_file, imported_name));
				}
				return imports;
			},
			() =>
				this._typescript_adapters.module_import.namespace_import(named_bindings).visit(
					(namespace_import) =>
						imports.set(namespace_import.name.text, { file: imported_file, name: "" }),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _composition model state initialization_. **/
	public constructor(options: TypeScriptCompositionModelOptions) {
		this._file = options.file;
		this._source_file = options.source_file;
		this._export_resolver = options.export_resolver;
		this._ast_adapters = options.ast_adapters;
		this._typescript_adapters = options.ast_adapters.typescript;
		const name_collector = new TypeScriptCompositionNameCollector(this._source_file, this._ast_adapters);
		const class_names = new Set([...name_collector.local_class_names(), ...name_collector.imported_names()]);
		this._dependency_collector = new TypeScriptConstructorDependencies(
			class_names,
			this._ast_adapters,
		);
	}

	/** Responsibilities: _local imports collection_. **/
	public imports(): Map<string, ImportedSymbol> {
		const imports = new Map<string, ImportedSymbol>();
		for (const statement of this._source_file.statements) {
			this._typescript_adapters.module_import.import_declaration(statement).visit(
				(declaration) => this.add_import(declaration, imports),
				() => undefined,
			);
		}
		return imports;
	}

	/** Responsibilities: _source classes collection_. **/
	public classes(): CodeClass[] {
		return this._source_file.statements.flatMap((statement) => this.classes_from_statement(statement));
	}
}
