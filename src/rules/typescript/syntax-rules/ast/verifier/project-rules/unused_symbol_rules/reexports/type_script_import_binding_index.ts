import type {
	TypeScriptImportBindingIndexContract,
	TypeScriptReexportImportCache,
	TypeScriptReexportImportTargets,
	TypeScriptReexportTarget,
} from "src/contracts/protocols/global_analysis_protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptImportClauseBindingsRequest,
	TypeScriptImportDeclarationBindingsRequest,
	TypeScriptNamedImportBindingsRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/reexports/types";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _TypeScript import binding indexing_, _import binding cache lifecycle_. **/
export class TypeScriptImportBindingIndex implements TypeScriptImportBindingIndexContract {
	private readonly _scanner: ProjectSourceScanContract;
	private readonly _available_files: Set<string>;
	private readonly _sources_by_path: ReadonlyMap<string, LintSourceRecordData>;
	private readonly _bindings_by_source: TypeScriptReexportImportCache;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _import clause binding collection_. **/
	private append_clause_bindings(request: TypeScriptImportClauseBindingsRequest): void {
		const { clause, module_source, bindings } = request;
		if (clause.name !== undefined) {
			bindings.set(clause.name.text, [{ source: module_source, name: "default" }]);
		}
		const named_bindings = clause.namedBindings;
		if (named_bindings !== undefined && this._module_bindings.is_named_imports(named_bindings)) {
			this.append_named_bindings({ named_bindings, module_source, bindings });
		}
	}

	/** Responsibilities: _named import binding collection_. **/
	private append_named_bindings(request: TypeScriptNamedImportBindingsRequest): void {
		const { named_bindings, module_source, bindings } = request;
		for (const element of named_bindings.elements) {
			let imported_name = element.name.text;
			if (element.propertyName !== undefined) {
				imported_name = element.propertyName.text;
			}
			let targets = bindings.get(element.name.text);
			if (targets === undefined) {
				targets = [];
				bindings.set(element.name.text, targets);
			}
			targets.push({ source: module_source, name: imported_name });
		}
	}

	/** Responsibilities: _source import bindings_. **/
	private append_resolved_import(
		importer: LintSourceRecordData,
		module_specifier: string,
		clause: ts.ImportClause,
		bindings: Map<string, TypeScriptReexportTarget[]>,
	): void {
		const target_path = this._scanner.resolved_import_path(
			importer.absolute_path,
			module_specifier,
			this._available_files,
		);
		const module_source = this._sources_by_path.get(target_path);
		if (module_source === undefined) {
			return;
		}
		this.append_clause_bindings({ clause, module_source, bindings });
	}

	/** Responsibilities: _source import binding collection_. **/
	private append_import_declaration(request: TypeScriptImportDeclarationBindingsRequest): void {
		const { importer, statement, bindings } = request;
		if (!this._module_bindings.is_import_declaration(statement)) {
			return;
		}
		const specifier = statement.moduleSpecifier;
		const clause = statement.importClause;
		if (!this._literals.is_string_literal(specifier) || clause === undefined) {
			return;
		}
		this.append_resolved_import(importer, specifier.text, clause, bindings);
	}

	/** Responsibilities: _source import bindings_. **/
	private import_bindings(importer: LintSourceRecordData): TypeScriptReexportImportTargets {
		const bindings = new Map<string, TypeScriptReexportTarget[]>();
		const statements = importer.typescript_ast.source_file_node().statements;
		for (const statement of statements) {
			this.append_import_declaration({ importer, statement, bindings });
		}
		return bindings;
	}

	/** Responsibilities: _import binding index initialization_. **/
	public constructor(
		scanner: ProjectSourceScanContract,
		available_files: Set<string>,
		sources_by_path: ReadonlyMap<string, LintSourceRecordData>,
		module_bindings: ModuleBindingAdapterProtocol,
		literals: TypeScriptAstExpressionLiteralAdapterProtocol,
	) {
		this._scanner = scanner;
		this._available_files = available_files;
		this._sources_by_path = sources_by_path;
		this._bindings_by_source = new Map();
		this._module_bindings = module_bindings;
		this._literals = literals;
	}

	/** Responsibilities: _import binding cache invalidation_. **/
	public invalidate(): void {
		this._bindings_by_source.clear();
	}

	/** Responsibilities: _imported binding targets_. **/
	public targets(importer_path: string, binding_name: string): readonly TypeScriptReexportTarget[] {
		const importer = this._sources_by_path.get(importer_path);
		if (importer === undefined) {
			return [];
		}
		const source_file = importer.typescript_ast.source_file_node();
		let bindings = this._bindings_by_source.get(source_file);
		if (bindings === undefined) {
			bindings = this.import_bindings(importer);
			this._bindings_by_source.set(source_file, bindings);
		}
		const targets = bindings.get(binding_name);
		if (targets === undefined) {
			return [];
		}
		return targets;
	}
}
