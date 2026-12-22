import { TypeScriptCreateRequireFactoryAliases } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_factory_aliases";
import { TypeScriptCreateRequireLoaderAliasIndex } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_loader_alias_index";
import { TypeScriptCreateRequireImportCollector } from "src/parser/analysis/module-resolution/type_script_create_require_import_collector";
import { TypeScriptImportSpecifierCollector } from "src/parser/analysis/module-resolution/type_script_import_specifier_collector";
import type {
	IntegrationBindingNamesRequest,
	IntegrationImportBindings,
	IntegrationImportClauseRequest,
	IntegrationNamedBindingsRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CreateRequireSpecifierContract } from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _integration import binding collection_, _side-effect import inventory_. **/
export class TypeScriptIntegrationImportBindings {
	private readonly _source_file: ts.SourceFile;
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _specifier_collector: TypeScriptImportSpecifierCollector;
	private readonly _factory_bindings: LoaderBindings;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _specifier_source_key = "create_require";
	private readonly _specifier_sources: Map<string, CreateRequireSpecifierContract>;
	private readonly _names: Map<string, string>;
	private readonly _side_effects: string[];

	/** Responsibilities: _ES import clause bindings_. **/
	private append_import_clause(request: IntegrationImportClauseRequest): void {
		const { clause, specifier } = request;
		if (clause.isTypeOnly) {
			return;
		}
		if (clause.name !== undefined) {
			this._names.set(clause.name.text, specifier);
		}
		const named_bindings = clause.namedBindings;
		if (named_bindings !== undefined) {
			this.append_named_bindings({ bindings: named_bindings, specifier });
		}
	}

	/** Responsibilities: _named import bindings_. **/
	private append_named_bindings(request: IntegrationNamedBindingsRequest): void {
		const { bindings, specifier } = request;
		this._typescript.module_import.namespace_import(bindings).visit((namespace_import) => {
				this._names.set(namespace_import.name.text, specifier);
			}, () => this._typescript.module_import.named_imports(bindings).visit((named_imports) => {
					for (const element of named_imports.elements) {
						if (!element.isTypeOnly) {
							this._names.set(element.name.text, specifier);
						}
					}
				}, () => undefined));
	}

	/** Responsibilities: _object integration binding indexing_. **/
	private object_binding_names(pattern: ts.ObjectBindingPattern, specifier: string): void {
		for (const element of pattern.elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append_binding_names({ name: binding_element.name, specifier }),
				() => undefined,
			);
		}
	}

	/** Responsibilities: _array integration binding indexing_. **/
	private array_binding_names(pattern: ts.ArrayBindingPattern, specifier: string): void {
		for (const element of pattern.elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append_binding_names({ name: binding_element.name, specifier }),
				() => undefined,
			);
		}
	}

	/** Responsibilities: _nested integration binding indexing_. **/
	private append_binding_names(request: IntegrationBindingNamesRequest): void {
		const { name, specifier } = request;
		this._typescript.syntax.identifier(name).visit(
			(identifier) => {
				this._names.set(identifier.text, specifier);
			},
			() =>
				this._typescript.declaration_structure.object_binding_pattern(name).visit(
				(pattern) => this.object_binding_names(pattern, specifier),
					() =>
						this._typescript.declaration_structure.array_binding_pattern(name).visit(
							(pattern) => this.array_binding_names(pattern, specifier),
							() => undefined,
						),
				),
		);
	}

	/** Responsibilities: _CommonJS initializer module resolution_. **/
	private variable_specifier(initializer: ts.Expression): string {
		return this._typescript.syntax.identifier(initializer).visit((identifier) => this._names.get(identifier.text) ?? "", () => this._typescript.expression_construction.call_expression(initializer).visit((call) => {
					const create_require_specifier = this.create_require_collector().specifier(call);
					if (create_require_specifier.length > 0) {
						return create_require_specifier;
					}
					return this._specifier_collector.specifier(call);
				}, () => ""));
	}

	/** Responsibilities: _variable integration binding names_. **/
	private append_variable_declaration(declaration: ts.VariableDeclaration): void {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return;
		}
		const specifier = this.variable_specifier(initializer);
		if (!this._path_syntax.integration_import_present([specifier])) {
			return;
		}
		this.append_binding_names({ name: declaration.name, specifier });
	}

	/** Responsibilities: _CommonJS import bindings_. **/
	private append_variable_bindings(statement: ts.VariableStatement): void {
		for (const declaration of statement.declarationList.declarations) {
			this.append_variable_declaration(declaration);
		}
	}

	/** Responsibilities: _TypeScript import-equals binding_. **/
	private append_import_equals(statement: ts.ImportEqualsDeclaration): void {
		if (statement.isTypeOnly) {
			return;
		}
		const specifier = this._specifier_collector.specifier(statement);
		if (this._path_syntax.integration_import_present([specifier])) {
			this._names.set(statement.name.text, specifier);
		}
	}

	/** Responsibilities: _ES import binding_. **/
	private append_es_import(statement: ts.ImportDeclaration): void {
		this._typescript.syntax.string_literal(statement.moduleSpecifier).visit((module_specifier) => {
				const specifier = module_specifier.text;
				if (!this._path_syntax.integration_import_present([specifier])) {
					return;
				}
				const clause = statement.importClause;
				if (clause === undefined) {
					this._side_effects.push(specifier);
					return;
				}
				this.append_import_clause({ clause, specifier });
			}, () => undefined);
	}

	/** Responsibilities: _integration import statement routing_. **/
	private append_statement(statement: ts.Statement): void {
		const is_import_equals = this._typescript.module_import.import_equals_declaration(statement).visit((import_equals) => {
				this.append_import_equals(import_equals);
				return true;
			}, () => false);
		if (is_import_equals) {
			return;
		}
		const is_variable_statement = this._typescript.member_declaration.variable_statement(statement).visit((variable_statement) => {
				this.append_variable_bindings(variable_statement);
				return true;
			}, () => false);
		if (is_variable_statement) {
			return;
		}
		this._typescript.module_import.import_declaration(statement).visit((import_declaration) => this.append_es_import(import_declaration), () => undefined);
	}

	/** Responsibilities: _initial binding collection_. **/
	private append_initial_bindings(): void {
		for (const statement of this._source_file.statements) {
			this.append_statement(statement);
		}
	}

	/** Responsibilities: _transitive binding collection_. **/
	private append_transitive_bindings(): void {
		let previous_size = -1;
		while (previous_size !== this._names.size) {
			previous_size = this._names.size;
			for (const statement of this._source_file.statements) {
				this._typescript.member_declaration.variable_statement(statement).visit((variable_statement) => this.append_variable_bindings(variable_statement), () => undefined);
			}
		}
	}

	/** Responsibilities: _createRequire binding collector assembly_. **/
	private create_require_collector(): CreateRequireSpecifierContract {
		const existing = this._specifier_sources.get(this._specifier_source_key);
		if (existing !== undefined) {
			return existing;
		}
		const loader_alias_index = new TypeScriptCreateRequireLoaderAliasIndex({
			source_file: this._source_file,
			bindings: this._factory_bindings,
			ast_adapters: this._ast_adapters,
		});
		const collector = new TypeScriptCreateRequireImportCollector({
			source_file: this._source_file,
			bindings: this._factory_bindings,
			ast_adapters: this._ast_adapters,
			loader_alias_index,
		});
		this._specifier_sources.set(this._specifier_source_key, collector);
		return collector;
	}

	/** Responsibilities: _source import binding_. **/
	public constructor(
		source_file: ts.SourceFile,
		path_syntax: TestIntegrationPathSyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._path_syntax = path_syntax;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		const factory_aliases = new TypeScriptCreateRequireFactoryAliases(source_file, this._ast_adapters);
		const factory_bindings: LoaderBindings = factory_aliases.bindings();
		this._factory_bindings = factory_bindings;
		this._specifier_sources = new Map();
		this._specifier_collector = new TypeScriptImportSpecifierCollector(
			source_file,
			factory_bindings.requires,
			this._ast_adapters,
			true,
		);
		this._names = new Map<string, string>();
		this._side_effects = [];
	}

	/** Responsibilities: _integration binding index_. **/
	public bindings(): IntegrationImportBindings {
		this.create_require_collector();
		this.append_initial_bindings();
		this.append_transitive_bindings();
		return { names: this._names };
	}

	/** Responsibilities: _side-effect module imports_. **/
	public side_effect_imports(): readonly string[] {
		return this._side_effects;
	}
}
