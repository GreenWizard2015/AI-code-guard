import { TypeScriptCreateRequireFactoryAliases } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_factory_aliases";
import { TypeScriptCreateRequireLoaderAliasIndex } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_loader_alias_index";
import { TypeScriptCreateRequireImportCollector } from "src/parser/analysis/module-resolution/type_script_create_require_import_collector";
import { TypeScriptImportSpecifierCollector } from "src/parser/analysis/module-resolution/type_script_import_specifier_collector";
import { TypeScriptIntegrationBindingPatternIndexer } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_binding_pattern_indexer";
import { TypeScriptIntegrationImportDeclarationBindings } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_import_declaration_bindings";
import type { IntegrationImportBindings } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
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
	private readonly _import_declarations: TypeScriptIntegrationImportDeclarationBindings;
	private readonly _factory_bindings: LoaderBindings;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _specifier_source_key = "create_require";
	private readonly _specifier_sources: Map<string, CreateRequireSpecifierContract>;
	private readonly _names: Map<string, string>;
	private readonly _side_effects: string[];
	private readonly _binding_patterns: TypeScriptIntegrationBindingPatternIndexer;

	/** Responsibilities: _CommonJS initializer module resolution_. **/
	private variable_specifier(initializer: ts.Expression): string {
		return this._typescript.syntax.identifier(initializer).visit(
			(identifier) => this._names.get(identifier.text) ?? "",
			() =>
				this._typescript.expression_construction.call_expression(initializer).visit(
					(call) => {
						const create_require_specifier = this.create_require_collector().specifier(call);
						if (create_require_specifier.length > 0) {
							return create_require_specifier;
						}
						return this._specifier_collector.specifier(call);
					},
					() => "",
				),
		);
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
		this._binding_patterns.append({ name: declaration.name, specifier });
	}

	/** Responsibilities: _CommonJS import bindings_. **/
	private append_variable_bindings(statement: ts.VariableStatement): void {
		for (const declaration of statement.declarationList.declarations) {
			this.append_variable_declaration(declaration);
		}
	}

	/** Responsibilities: _integration import statement routing_. **/
	private append_statement(statement: ts.Statement): void {
		this._typescript.module_import.import_equals_declaration(statement).visit(
			(import_equals) => this._import_declarations.append_import_equals(import_equals),
			() =>
				this._typescript.member_declaration.variable_statement(statement).visit(
					(variable_statement) => this.append_variable_bindings(variable_statement),
					() =>
						this._typescript.module_import.import_declaration(statement).visit(
							(import_declaration) => this._import_declarations.append_es_import(import_declaration),
							() => undefined,
						),
				),
		);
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
				this._typescript.member_declaration.variable_statement(statement).visit(
					(variable_statement) => this.append_variable_bindings(variable_statement),
					() => undefined,
				);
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
		this._binding_patterns = new TypeScriptIntegrationBindingPatternIndexer(this._names, this._typescript);
		this._import_declarations = new TypeScriptIntegrationImportDeclarationBindings(
			path_syntax,
			this._specifier_collector,
			this._typescript,
			this._names,
			this._side_effects,
		);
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
