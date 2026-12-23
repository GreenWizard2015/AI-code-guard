import { TypeScriptImportBindingCollector } from "src/linting/orchestration/runtime/typescript/type_script_import_binding_collector";
import type {
	ImportBindingRequest,
	NamespaceBaseRequest,
	NamespaceImportName,
	NamespaceImportRequest,
} from "src/linting/orchestration/runtime/typescript/type_script_scanner_project_name_types";
import type { TypeScriptScannerOptions } from "src/model_types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ProjectNameMembershipContract, ProjectNameSetContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { NormalizedAstFile } from "src/types";
import type { AstClassNode } from "src/types";
import type { TypeScriptAstFileContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _project name collection_, _external import filtering_. **/
export class TypeScriptScannerProjectNames implements ProjectNameMembershipContract {
	private readonly _options: TypeScriptScannerOptions;
	private readonly _project_names: ProjectNameSetContract;
	private readonly _additions: Set<string>;
	private readonly _exclusions: Set<string>;
	private readonly _source_file: ts.SourceFile;
	private readonly _classes: readonly AstClassNode[];
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _string_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_resolver: TypeScriptModuleResolverContract;

	/** Responsibilities: _project namespace base collection_. **/
	private append_namespace_bases(request: NamespaceBaseRequest): void {
		const { module_path, namespace, additions } = request;
		const { module_resolver, project_files } = this._options.module_scope;
		const prefix = `${namespace}.`;
		for (const class_node of this._classes) {
			for (const base of class_node.structure.base_class_names) {
				if (!base.startsWith(prefix)) {
					continue;
				}
				const imported_name = base.slice(prefix.length);
				const resolved = module_resolver.resolve({ file: module_path, name: imported_name });
				if (project_files.has(resolved.file)) {
					additions.add(base);
				}
			}
		}
	}

	/** Responsibilities: _namespace-import project bases_. **/
	private append_namespace_import(request: NamespaceImportRequest): void {
		const { statement, module_path, additions } = request;
		const namespace = this.project_namespace(statement);
		if (!namespace.selected) {
			return;
		}
		const { project_files } = this._options.module_scope;
		if (!project_files.has(module_path)) {
			return;
		}
		this.append_namespace_bases({ module_path, namespace: namespace.value, additions });
	}

	/** Responsibilities: _namespace import name_. **/
	private project_namespace(statement: ts.ImportDeclaration): NamespaceImportName {
		const import_clause = statement.importClause;
		if (import_clause === undefined) {
			return { selected: false, value: "" };
		}
		const namespace = import_clause.namedBindings;
		if (namespace === undefined) {
			return { selected: false, value: "" };
		}
		if (!this._module_bindings.is_namespace_import(namespace)) {
			return { selected: false, value: "" };
		}
		return { selected: true, value: namespace.name.text };
	}

	/** Responsibilities: _project-name synchronization_. **/
	private apply_import_names(additions: ReadonlySet<string>, exclusions: ReadonlySet<string>): void {
		for (const name of additions) {
			this._exclusions.delete(name);
			this._additions.add(name);
		}
		for (const name of exclusions) {
			this._additions.delete(name);
			this._exclusions.add(name);
		}
	}

	/** Responsibilities: _import binding index_. **/
	private append_import(request: ImportBindingRequest): void {
		const { statement, module_path, additions, exclusions } = request;
		const collector = new TypeScriptImportBindingCollector(statement, this._options, module_path);
		collector.collect();
		collector.append_to(additions, exclusions);
		this.append_namespace_import({ statement, module_path, additions });
	}

	/** Responsibilities: _project name index initialization_. **/
	public constructor(
		options: TypeScriptScannerOptions,
		ast_file: TypeScriptAstFileContract,
		ast: NormalizedAstFile,
		project_names: ProjectNameSetContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._options = options;
		this._project_names = project_names;
		this._additions = new Set<string>();
		this._exclusions = new Set<string>();
		this._source_file = ast_file.source_file_node();
		this._module_resolver = options.module_scope.module_resolver;
		this._classes = ast.source.classes;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._string_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _project name membership_. **/
	public contains(name: string): boolean {
		if (this._exclusions.has(name)) {
			return false;
		}
		if (this._additions.has(name)) {
			return true;
		}
		return this._project_names.has(name);
	}

	/** Responsibilities: _project import name collection_, _external import filtering_. **/
	public collect(): void {
		const additions = new Set<string>();
		const exclusions = new Set<string>();
		for (const statement of this._source_file.statements) {
			if (!this._module_bindings.is_import_declaration(statement)) {
				continue;
			}
			if (!this._string_literals.is_string_literal(statement.moduleSpecifier)) {
				continue;
			}
			const module_path = this._module_resolver.module_symbol(
				this._source_file.fileName,
				statement.moduleSpecifier.text,
			);
			if (statement.importClause !== undefined) {
				this.append_import({ statement, module_path, additions, exclusions });
			}
		}
		this.apply_import_names(additions, exclusions);
	}
}
