import type {
	ImportedHelperSource,
	ProcessAnalysisResultContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type ts from "typescript";

/** Responsibilities: _imported helper source_, _exported helper name_. **/
export type ImportedHelperProcessSource = {
	readonly source: ts.SourceFile;
	readonly exported_name: string;
};

/** Responsibilities: _global process argument query_. **/
export type GlobalProcessArgumentQuery = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
};

/** Responsibilities: _global process argument boundary_. **/
export interface GlobalProcessArgumentAnalysisContract {
	contains_process(query: GlobalProcessArgumentQuery): boolean;
}

/** Responsibilities: _scope initializer query_. **/
export type ImportedHelperLookupRequest = {
	readonly name: string;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

/** Responsibilities: _scope initializer state_. **/
export type ScopeInitializerState = {
	readonly binds_name: boolean;
	readonly value: ProcessAnalysisResultContract<ts.Expression>;
};

/** Responsibilities: _property resolution query_. **/
export type ImportedHelperPropertyRequest = {
	readonly property_name: string;
	readonly location: ts.Node;
	readonly visited: ReadonlySet<string>;
};

/** Responsibilities: _helper factory lookup query_. **/
export type ImportedHelperFactoryLookupRequest = {
	readonly call: ts.CallExpression;
	readonly instances: ReadonlyMap<string, ImportedHelperProcessSource>;
};

/** Responsibilities: _helper factory instance query_. **/
export type ImportedHelperFactoryInstanceRequest = {
	readonly factory_call: ts.PropertyAccessExpression;
	readonly imported: ImportedHelperProcessSource;
	readonly static_factory: boolean;
};

/** Responsibilities: _factory method lookup query_. **/
export type FactoryMethodLookup = {
	readonly declaration: ts.ClassDeclaration;
	readonly factory_name: string;
	readonly static_factory: boolean;
};

/** Responsibilities: _factory method candidate_. **/
export type FactoryMethodCandidate = {
	readonly factory_name: string;
	readonly static_factory: boolean;
};

/** Responsibilities: _factory instance return query_. **/
export type FactoryReturnQuery = {
	readonly factory: ts.MethodDeclaration;
	readonly class_name: string;
};

/** Responsibilities: _helper import binding query_. **/
export type ImportedHelperBindingRequest = {
	readonly imported: ImportedHelperSource;
	readonly marker: string;
	readonly names: Map<string, string>;
};

/** Responsibilities: _helper instance value query_. **/
export type HelperInstanceValueQuery = {
	readonly alias: string;
	readonly value: ts.Expression;
	readonly location: ts.Node;
};

/** Responsibilities: _new helper instance query_. **/
export type NewHelperInstanceAliasQuery = {
	readonly alias: string;
	readonly expression: ts.NewExpression;
	readonly location: ts.Node;
};

/** Responsibilities: _existing helper alias query_. **/
export type ExistingHelperInstanceAliasQuery = {
	readonly alias: string;
	readonly source_alias: string;
};

export type CallableImportedHelperSourceLookup = (
	request: ImportedHelperLookupRequest,
) => ProcessAnalysisResultContract<ImportedHelperProcessSource>;

export type CallableImportedHelperFactoryLookup = (
	request: ImportedHelperFactoryLookupRequest,
) => ProcessAnalysisResultContract<ImportedHelperProcessSource>;

export type CallableProcessArgumentCheck = (argument: ts.Expression, call: ts.CallExpression) => boolean;

export type ImportedHelperUsageIndexRequest = {
	readonly scopes: readonly ts.Node[];
	readonly process_required_names: ReadonlySet<string>;
	readonly helper_source_for: CallableImportedHelperSourceLookup;
	readonly factory_returns_helper: CallableImportedHelperFactoryLookup;
	readonly process_argument: CallableProcessArgumentCheck;
};

export type ImportedHelperInstanceIndexRequest = {
	readonly scopes: readonly ts.Node[];
	readonly helper_source_for: CallableImportedHelperSourceLookup;
	readonly factory_returns_helper: CallableImportedHelperFactoryLookup;
};

export type ImportedHelperAliasIndexRequest = {
	readonly scopes: readonly ts.Node[];
	readonly required_names: ReadonlySet<string>;
};

export type DestructuredHelperBindingQuery = {
	readonly node: ts.VariableDeclaration;
	readonly binding: ts.BindingElement;
};

/** Responsibilities: _destructured helper binding instance_. **/
export type DestructuredHelperBindingInstance = {
	readonly name: string;
	readonly property_name: string;
	readonly object: ts.ObjectLiteralExpression;
};

export type DestructuredHelperInstanceIndexRequest = {
	readonly instances: Map<string, ImportedHelperProcessSource>;
	readonly helper_source_for: CallableImportedHelperSourceLookup;
};

/** Responsibilities: _property assignment lookup_. **/
export type PropertyAssignmentLookup = {
	readonly object: ts.ObjectLiteralExpression;
	readonly name: string;
};
