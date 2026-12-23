import { TypeScriptCreateRequireFactoryAliases } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_factory_aliases";
import { TypeScriptCreateRequireLoaderAliasIndex } from "src/parser/analysis/module-resolution/require_aliases/type_script_create_require_loader_alias_index";
import { TypeScriptCreateRequireImportCollector } from "src/parser/analysis/module-resolution/type_script_create_require_import_collector";
import { TypeScriptImportSpecifierCollector } from "src/parser/analysis/module-resolution/type_script_import_specifier_collector";
import { TypeScriptIntegrationImportReferenceScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/integration-imports/type_script_integration_import_reference_scanner";
import { TypeScriptIntegrationBindingUsage } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_integration_binding_usage";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CreateRequireSpecifierContract } from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _dynamic integration imports_, _runtime module imports_. **/
export class TypeScriptIntegrationImportScanner {
	private readonly _source_file: ts.SourceFile;
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _specifier_collector: TypeScriptImportSpecifierCollector;
	private readonly _create_require_collector: CreateRequireSpecifierContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _reference_scanner: TypeScriptIntegrationImportReferenceScanner;

	/** Responsibilities: _callback integration import detection_. **/
	private callback_imported(callback: ts.Node): boolean {
		const loader_imports = this._create_require_collector.collect_scope(callback);
		if (this._path_syntax.integration_import_present(loader_imports)) {
			return true;
		}
		return this._reference_scanner.contains_matching_node(callback, (node) => {
			if (this._typescript.module_analysis.type_only_import(node)) {
				return "skip";
			}
			const specifier = this._specifier_collector.specifier(node);
			if (this._path_syntax.integration_import_present([specifier])) {
				return "match";
			}
			return "continue";
		});
	}

	/** Responsibilities: _nested runtime import collection_. **/
	private append_runtime_imports(runtime_node: ts.Node, imports: string[]): void {
		if (this._typescript.module_analysis.type_only_declaration(runtime_node)) {
			return;
		}
		this.append_standard_import(runtime_node, imports);
		this._typescript.traversal.for_each_child(runtime_node, (child) => this.append_runtime_imports(child, imports));
	}

	/** Responsibilities: _standard runtime import_. **/
	private append_standard_import(import_node: ts.Node, imports: string[]): void {
		const specifier = this._specifier_collector.specifier(import_node);
		if (specifier.length > 0) {
			imports.push(specifier);
			const static_import = this._typescript.module_analysis.module_declaration(import_node);
			if (static_import) {
				return;
			}
		}
	}

	/** Responsibilities: _integration import scanner initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		path_syntax: TestIntegrationPathSyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._typescript = ast_adapters.typescript;
		this._reference_scanner = new TypeScriptIntegrationImportReferenceScanner(this._typescript);
		this._source_file = source_file;
		this._path_syntax = path_syntax;
		const factory_aliases = new TypeScriptCreateRequireFactoryAliases(source_file, ast_adapters);
		const factory_bindings: LoaderBindings = factory_aliases.bindings();
		const loader_alias_index = new TypeScriptCreateRequireLoaderAliasIndex({
			source_file,
			bindings: factory_bindings,
			ast_adapters,
		});
		this._specifier_collector = new TypeScriptImportSpecifierCollector(
			source_file,
			factory_bindings.requires,
			ast_adapters,
			true,
		);
		this._create_require_collector = new TypeScriptCreateRequireImportCollector({
			source_file,
			bindings: factory_bindings,
			ast_adapters,
			loader_alias_index,
		});
	}

	/** Responsibilities: _module import collection_. **/
	public module_imports(): string[] {
		const marked: string[] = [];
		for (const statement of this._source_file.statements) {
			this._reference_scanner.visit_runtime_calls(statement, (node) => {
				let specifier = this._create_require_collector.builtin_specifier(node);
				if (specifier.length === 0) {
					specifier = this._specifier_collector.specifier(node);
				}
				const variable_initializer = this._typescript.module_analysis.variable_initializer(node);
				if (!variable_initializer && this._path_syntax.integration_import_present([specifier])) {
					marked.push(specifier);
				}
			});
		}
		return marked;
	}

	/** Responsibilities: _runtime import collection_. **/
	public runtime_imports(): string[] {
		const imports = this._create_require_collector.collect();
		this.append_runtime_imports(this._source_file, imports);
		return imports;
	}

	/** Responsibilities: _file integration import classification_. **/
	public file_imported(specifiers: readonly string[]): boolean {
		for (const specifier of specifiers) {
			if (this._path_syntax.integration_import_present([specifier])) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _scoped integration import detection_. **/
	public integration_import_present(
		scopes: readonly ts.Node[],
		integration_bindings: ReadonlyMap<string, string>,
		ast_adapters: TypeScriptAstAdapterDependencies,
	): boolean {
		for (const scope of scopes) {
			const binding_usage = new TypeScriptIntegrationBindingUsage(scope, integration_bindings, ast_adapters);
			if (binding_usage.scoped_references() || this.callback_imported(scope)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _module binding references_. **/
	public module_calls_binding(names: ReadonlyMap<string, string>): boolean {
		for (const statement of this._source_file.statements) {
			if (this._typescript.module_analysis.import_export(statement)) {
				continue;
			}
			if (this._reference_scanner.module_call(statement, { bindings: names })) {
				return true;
			}
		}
		return false;
	}
}
