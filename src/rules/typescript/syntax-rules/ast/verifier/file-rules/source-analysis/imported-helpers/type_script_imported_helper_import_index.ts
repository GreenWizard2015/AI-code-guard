import { ImportedHelperModuleMarkerIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/imported_helper_module_marker_index";
import type { ImportedHelperProcessSource } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { ImportedHelperBindingRequest } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type {
	ImportedHelperSource,
	IntegrationImportBindings,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _import binding analysis_, _helper source tracking_. **/
export class TypeScriptImportedHelperImportIndex {
	private readonly _source_file: ts.SourceFile;
	private readonly _module_markers: ImportedHelperModuleMarkerIndex;
	private readonly _process_required_sources: Map<string, ImportedHelperProcessSource>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _default helper import binding_. **/
	private append_default_binding(clause: ts.ImportClause, default_binding_context: ImportedHelperBindingRequest): void {
		if (clause.name === undefined) {
			return;
		}
		if (this._module_markers.helper_requires_process({ source: default_binding_context.imported.source })) {
			this._process_required_sources.set(clause.name.text, {
				source: default_binding_context.imported.source,
				exported_name: "default",
			});
			return;
		}
		default_binding_context.names.set(clause.name.text, default_binding_context.marker);
	}

	/** Responsibilities: _named helper import bindings_. **/
	private append_named_bindings(clause: ts.ImportClause, named_bindings_context: ImportedHelperBindingRequest): void {
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return;
		}
		this._typescript.module_import.namespace_import(bindings).visit(
			(namespace_binding) => this.append_namespace_binding(namespace_binding, named_bindings_context),
			() =>
				this._typescript.module_import.named_imports(bindings).visit(
					(named_imports) => {
						for (const element of named_imports.elements) {
							if (element.isTypeOnly) {
								continue;
							}
							const imported_name = this.imported_export_name(element);
							this.append_named_binding(element.name.text, imported_name, named_bindings_context);
						}
					},
					() => undefined,
				),
		);
	}

	/** Responsibilities: _namespace helper import binding_. **/
	private append_namespace_binding(
		binding: ts.NamespaceImport,
		namespace_binding_context: ImportedHelperBindingRequest,
	): void {
		if (this._module_markers.helper_requires_process({ source: namespace_binding_context.imported.source })) {
			this._process_required_sources.set(binding.name.text, {
				source: namespace_binding_context.imported.source,
				exported_name: "*",
			});
			return;
		}
		namespace_binding_context.names.set(binding.name.text, namespace_binding_context.marker);
	}

	/** Responsibilities: _imported helper export name_. **/
	private imported_export_name(element: ts.ImportSpecifier): string {
		const property_name = element.propertyName;
		if (property_name === undefined) {
			return element.name.text;
		}
		return property_name.text;
	}

	/** Responsibilities: _named helper import binding_. **/
	private append_named_binding(
		local_name: string,
		exported_name: string,
		named_binding_context: ImportedHelperBindingRequest,
	): void {
		if (this._module_markers.helper_requires_process({ source: named_binding_context.imported.source })) {
			this._process_required_sources.set(local_name, {
				source: named_binding_context.imported.source,
				exported_name,
			});
			return;
		}
		named_binding_context.names.set(local_name, named_binding_context.marker);
	}

	/** Responsibilities: _helper binding classification_. **/
	private append_import_bindings(
		statement: ts.ImportDeclaration,
		source: ImportedHelperSource,
		names: Map<string, string>,
	): void {
		let marker_value: string | undefined;
		this._module_markers.first_marker(source).visit(
			() => undefined,
			(marker) => {
				marker_value = marker;
			},
		);
		if (marker_value === undefined) {
			return;
		}
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return;
		}
		const binding_request = { imported: source, marker: marker_value, names };
		this.append_default_binding(clause, binding_request);
		this.append_named_bindings(clause, binding_request);
	}

	/** Responsibilities: _helper import state initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		source_path: string,
		source_files: ReadonlyMap<string, ts.SourceFile>,
		path_syntax: TestIntegrationPathSyntaxContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._typescript = ast_adapters.typescript;
		this._module_markers = new ImportedHelperModuleMarkerIndex(
			source_file,
			source_path,
			source_files,
			path_syntax,
			ast_adapters,
		);
		this._process_required_sources = new Map<string, ImportedHelperProcessSource>();
	}

	/** Responsibilities: _import binding integration markers_. **/
	public bindings(): IntegrationImportBindings {
		const names = new Map<string, string>();
		this._process_required_sources.clear();
		for (const statement of this._source_file.statements) {
			this._typescript.module_import.import_declaration(statement).visit(
				(import_declaration) => {
					const imported = this._module_markers.imported_test_helper(import_declaration);
					imported.visit(
						() => undefined,
						(source) => this.append_import_bindings(import_declaration, source, names),
					);
				},
				() => undefined,
			);
		}
		return { names };
	}

	/** Responsibilities: _process helper source state_. **/
	public required_helper_sources(): ReadonlyMap<string, ImportedHelperProcessSource> {
		return this._process_required_sources;
	}
}
