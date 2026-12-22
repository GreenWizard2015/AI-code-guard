import type { TypeScriptReexportTarget } from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _default and namespace import binding collection_. **/
export type TypeScriptImportClauseBindingsRequest = {
	readonly clause: ts.ImportClause;
	readonly module_source: LintSourceRecordData;
	readonly bindings: Map<string, TypeScriptReexportTarget[]>;
};

/** Responsibilities: _named import binding collection_. **/
export type TypeScriptNamedImportBindingsRequest = {
	readonly named_bindings: ts.NamedImports;
	readonly module_source: LintSourceRecordData;
	readonly bindings: Map<string, TypeScriptReexportTarget[]>;
};

/** Responsibilities: _resolved import declaration binding collection_. **/
export type TypeScriptImportDeclarationBindingsRequest = {
	readonly importer: LintSourceRecordData;
	readonly statement: ts.Statement;
	readonly bindings: Map<string, TypeScriptReexportTarget[]>;
};

/** Responsibilities: _TypeScript re-export graph configuration_. **/
export type TypeScriptReexportGraphOptions = {
	readonly scanner: ProjectSourceScanContract;
	readonly available_files: Set<string>;
	readonly sources_by_path: ReadonlyMap<string, LintSourceRecordData>;
	readonly definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>;
	readonly module_binding_adapter: ModuleBindingAdapterProtocol;
	readonly expression_literal_adapter: TypeScriptAstExpressionLiteralAdapterProtocol;
};
