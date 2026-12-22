import type {
	TypeScriptReexportTarget,
	UnusedSymbolAliasIndexContract,
} from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolReceiverContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { UnusedSourceImportCache, UnusedSymbolDefinition, UnusedSymbolKind } from "src/core/unused_symbol_types";
import type {
	TypeScriptAstNodeObserverRegistryConstructorContract,
	TypeScriptAstNodeObserverRegistryContract,
} from "src/parser/analysis/protocols";
import type { ModuleBindingAdapterProtocol, TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { RuleContract } from "src/reporting_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { SourceReferenceIndexContract } from "src/shared_services_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _unused symbol rule inputs_. **/
export type UnusedSymbolRuleAnalysisOptions = {
	readonly test_path_syntax: TestPathSyntaxContract;
	readonly rules: ReadonlyMap<UnusedSymbolKind, RuleContract>;
	readonly test_only_rule: RuleContract;
	readonly sources: readonly LintSourceRecordData[];
	readonly scanner: ProjectSourceScanContract;
	readonly registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
};

/** Responsibilities: _unused symbol rule adapters_. **/
export type UnusedSymbolRuleAdapterOptions = {
	readonly expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	readonly declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	readonly module_binding_adapter: ModuleBindingAdapterProtocol;
	readonly expression_literal_adapter: TypeScriptAstExpressionLiteralAdapterProtocol;
	readonly type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _unused symbol rule inputs_. **/
export type UnusedSymbolRulesOptions = {
	readonly analysis: UnusedSymbolRuleAnalysisOptions;
	readonly adapters: UnusedSymbolRuleAdapterOptions;
};

/** Responsibilities: _unused symbol reference source_. **/
export type UnusedSymbolReferenceSourceOptions = {
	scanner: ProjectSourceScanContract;
	available_files: Set<string>;
	definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>;
	import_cache: UnusedSourceImportCache;
};

/** Responsibilities: _unused symbol reference operations_. **/
export type UnusedSymbolReferenceOperations = {
	references: SourceReferenceIndexContract<string>;
	node_dispatcher: TypeScriptAstNodeObserverRegistryContract<LintSourceRecordData>;
	alias_index: UnusedSymbolAliasIndexContract;
	receiver: UnusedSymbolReceiverContract;
};

/** Responsibilities: _unused symbol reference adapters_. **/
export type UnusedSymbolReferenceAdapters = {
	expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;
	module_binding_adapter: ModuleBindingAdapterProtocol;
	expression_literal_adapter: TypeScriptAstExpressionLiteralAdapterProtocol;
};

/** Responsibilities: _unused symbol reference index dependencies_. **/
export type UnusedSymbolReferenceIndexOptions = {
	source: UnusedSymbolReferenceSourceOptions;
	operations: UnusedSymbolReferenceOperations;
	adapters: UnusedSymbolReferenceAdapters;
};

/** Responsibilities: _unused symbol import index dependencies_. **/
export type UnusedSymbolImportIndexOptions = {
	scanner: ProjectSourceScanContract;
	available_files: Set<string>;
	definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>;
	import_cache: UnusedSourceImportCache;
	alias_index: UnusedSymbolAliasIndexContract;
	module_binding_adapter: ModuleBindingAdapterProtocol;
	expression_literal_adapter: TypeScriptAstExpressionLiteralAdapterProtocol;
};

/** Responsibilities: _unused-symbol ownership analysis dependencies_. **/
export type UnusedSymbolOwnershipOptions = {
	readonly scanner: ProjectSourceScanContract;
	readonly available_files: Set<string>;
	readonly definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>;
	readonly import_cache: UnusedSourceImportCache;
	readonly receiver: UnusedSymbolReceiverContract;
	readonly callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
};

/** Responsibilities: _TypeScript re-export walker dependencies_. **/
export type TypeScriptReexportWalkerOptions = {
	scanner: ProjectSourceScanContract;
	available_files: Set<string>;
	sources_by_path: ReadonlyMap<string, LintSourceRecordData>;
	definitions_by_file: ReadonlyMap<string, readonly UnusedSymbolDefinition[]>;
	module_bindings: ModuleBindingAdapterProtocol;
	literals: TypeScriptAstExpressionLiteralAdapterProtocol;
};

/** Responsibilities: _object property reference source_, _property syntax node_. **/
export type UnusedSymbolObjectPropertyUsage = {
	source: LintSourceRecordData;
	property: ts.ObjectLiteralElementLike;
};

/** Responsibilities: _TypeScript re-export walker adapter_. **/
export interface TypeScriptReexportWalkerAdapterProtocol {
	resolve(query: TypeScriptReexportTarget): UnusedSymbolDefinition[];
}
