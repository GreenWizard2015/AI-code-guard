import type { CallableClassIndex, ParsedFile } from "src/analysis/metrics/types";
import type { ReadonlyStringSetMap } from "src/analysis_types";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { RuleContextContract } from "src/linting/types";
import type {
	DirectorySourceAnalysis,
	DirectorySourceAnalysisInput,
	ReadonlySourceDirectoryChildren,
	SubdirectoryViolationInput,
} from "src/model_types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { AstPropertySourceIndexContract } from "src/source_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptPropertyModuleResolverContract } from "src/type_script_module_protocols";
import type {
	AstClassNode,
	AstTypeMemberRecord,
	DuplicateTypeShape,
	NamedLine,
	NamedSymbol,
	NormalizedAstFile,
} from "src/types";
import type { AstCallableNode } from "src/types";
import type { CallableRuleAppender } from "src/types";
import type { CallableOwnershipRequest } from "src/types";
import type { TypeScriptStaticArrayValuesContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _temporal field reader ownership_, _reader lookup_. **/
export interface TemporalFieldReaderIndexContract {
	add(field: string, callable_index: number): void;
	different_callable_reads(field: string, callable_index: number): boolean;
}

/** Responsibilities: _source file discovery_. **/
export interface LintFileDiscoveryContract {
	walk_files_from(paths: readonly string[]): string[];
}

/** Responsibilities: _process signal handling_. **/
export type ProcessId = { value: number };
/** Responsibilities: _process liveness_. **/
export interface ProcessLivenessContract {
	pid_exists(process_id: ProcessId): boolean;
}

/** Responsibilities: _operating-system process signaling_. **/
export interface ProcessKillContract {
	kill(pid: number, signal: number): boolean;
}

/** Responsibilities: _declaration name lookup_, _symbol reference indexing_. **/
export interface TypeScriptDeclarationNameIndexContract {
	name_matches(declaration_node: ts.Node, identifier_node: ts.Node): boolean;
	append_symbol_reference(candidate: ts.Node, line: number, references: NamedLine[]): void;
}

/** Responsibilities: _directory facade diagnostics_. **/
export interface DirectoryFacadeRulesContract {
	facade_violations(
		repo_root: string,
		source_files: readonly string[],
		source_asts: ReadonlyMap<string, NormalizedAstFile>,
	): ViolationContract[];
}

/** Responsibilities: _directory source indexing_, _directory structure diagnostics_. **/
export interface DirectorySourceStructureContract {
	source_directory_children(source_directories: Iterable<string>): ReadonlySourceDirectoryChildren;
	directories_to_check(source_directories: Iterable<string>, selection_root: string): Set<string>;
	source_subdirectory_violation(request: SubdirectoryViolationInput): ViolationContract[];
	source_analysis(request: DirectorySourceAnalysisInput): DirectorySourceAnalysis;
}

/** Responsibilities: _unnecessary undefined-check syntax adapters_. **/
export type UnnecessaryUndefinedCheckAdapters = {
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _unnecessary undefined-check dependencies_. **/
export type UnnecessaryUndefinedCheckOptions = {
	readonly source_file: ts.SourceFile;
	readonly append_rule: CallableRuleAppender;
	readonly source_resolver: SourceFileResolverContract;
	readonly module_exports: TypeScriptPropertyModuleResolverContract;
	readonly source_index: AstPropertySourceIndexContract;
	readonly expression_names: ExpressionNamesContract;
	readonly ast_adapters: UnnecessaryUndefinedCheckAdapters;
};

/** Responsibilities: _process signal handling_. **/
export type ProcessGroupReference = { id: number };
export type OwnedProcessGroup = { id: number; token: string };

/** Responsibilities: _process signal handling_. **/
export interface ProcessSignalContract extends ProcessLivenessContract {
	group_exists(group: ProcessGroupReference): boolean;
	group_contains_token(owner: OwnedProcessGroup): boolean;
	terminate_owned_group(ownership: OwnedProcessGroup): boolean;
	terminate_group(target: ProcessGroupReference): boolean;
}

/** Responsibilities: _boundary failure categories_. **/
export enum BoundaryFailureCategory {
	System = "system",
	Permission = "permission",
	MissingProcess = "missing-process",
	CacheRead = "cache-read",
	JsonParse = "json-parse",
}

/** Responsibilities: _operating-system failure classification_. **/
export interface SystemFailureClassificationContract {
	check(message: string, category: BoundaryFailureCategory): boolean;
}

/** Responsibilities: _method order validation_. **/
export interface MethodOrderContract {
	append_order(violations: ViolationContract[]): void;
}

/** Responsibilities: _symbol naming validation_. **/
export interface NamingSupportContract {
	append_symbol_violations(violations: ViolationContract[]): void;
	append_type_violations(violations: ViolationContract[]): void;
	append_numeric_violations(violations: ViolationContract[]): void;
}

/** Responsibilities: _naming diagnostic source position_. **/
export type NamingSourceLocation = { readonly line: number };

/** Responsibilities: _name validation_. **/
export interface NamingValidationContract {
	append_standard_violation(violations: ViolationContract[], symbol: NamedSymbol): void;
	append_type_violation(violations: ViolationContract[], declaration: NamedLine): void;
}

/** Responsibilities: _numeric name violation aggregation_. **/
export type NumericNameReportingContext = {
	readonly violations: ViolationContract[];
	readonly reported: Set<string>;
};

/** Responsibilities: _source-qualified callable identity resolution_. **/
export interface CallableSourceIdentityGraphContract {
	index_sources(parsed_files: readonly ParsedFile[]): void;
	class_ancestors(identity: string): Set<string>;
	concrete_descendants(class_nodes: CallableClassIndex): ReadonlyStringSetMap;
	visible_type_members(type_name: string, source_file: string): string[];
	class_identities(name: string, source_file: string): string[];
}

/** Responsibilities: _concrete descendant relationships lookup_. **/
export interface CallableConcreteDescendantIndexContract {
	candidates(right_ids: readonly string[]): readonly string[];
	present(right_ids: readonly string[], left: string, identities: CallableSourceIdentityGraphContract): boolean;
}

/** Responsibilities: _callable owner matching graph_. **/
export interface CallableOwnershipMatchGraphContract {
	match(request: CallableOwnershipRequest): boolean;
}

/** Responsibilities: _callable import scope resolution_. **/
export interface CallableSourceImportScopeContract {
	imports_for(file: string): ReadonlySet<string>;
	scope_files(file: ParsedFile): ReadonlySet<string>;
}

/** Responsibilities: _static array source expansion_. **/
export interface StaticArraySourceAppenderContract {
	append(values: ts.Expression[], expression: ts.Expression): boolean;
}

/** Responsibilities: _recursive static array ownership_, _array source expansion_. **/
export interface StaticArrayExpressionOwnerContract extends TypeScriptStaticArrayValuesContract {}

/** Responsibilities: _lazy static array values_. **/
export interface StaticExpressionArrayContract {
	size(): bigint;
	contains(index: bigint): boolean;
	at(index: bigint): ts.Expression;
	slice(start: number): StaticExpressionArrayContract;
	append_to(target: ts.Expression[]): void;
}

/** Responsibilities: _static array index values_. **/
export type StaticExpressionArrayIndex = {
	readonly value: bigint;
};

/** Responsibilities: _static array source candidate_. **/
export type StaticArraySourceCandidate = {
	readonly name: string;
	readonly current: ts.Expression;
};

/** Responsibilities: _static array assignment values_. **/
export type StaticArrayAssignment = {
	readonly name: string;
	readonly values: StaticExpressionArrayContract;
};

/** Responsibilities: _pointless assignment rule collection_. **/
export interface PointlessAssignmentsContract {
	append_assignment_violations(): void;
}

/** Responsibilities: _TypeScript callable node construction_. **/
export interface CallableNodesContract {
	interface_node(node: ts.InterfaceDeclaration): AstClassNode;
	class_method_nodes(node: ts.ClassLikeDeclaration, fallback_name: string): AstCallableNode[];
	variable_callable_nodes(statement: ts.VariableStatement): AstCallableNode[];
	function_declaration_node(statement: ts.FunctionDeclaration): AstCallableNode;
}

/** Responsibilities: _private member names_. **/
/** Responsibilities: _unnecessary undefined-check rule collection_. **/
export interface UnnecessaryUndefinedCheckContract {
	append(node: ts.Node): void;
}

/** Responsibilities: _undefined check candidate classification_. **/
/** Responsibilities: _duplicate type-shape collection_. **/
export interface DuplicateTypeShapesContract {
	typescript(source_file: ts.SourceFile): readonly DuplicateTypeShape[];
	python(classes: readonly AstClassNode[]): readonly DuplicateTypeShape[];
}

/** Responsibilities: _proxy rule classification_. **/
export interface ProxyRulesContract {
	proxy_callable(node: ts.Node): boolean;
	proxy_lambda(node: ts.Node): boolean;
}

/** Responsibilities: _value rule classification_. **/
export interface ValueRulesContract {
	repeated_typeof(node: ts.TypeOfExpression): boolean;
	typed_primitive(expression: ts.Expression, source_file: ts.SourceFile): boolean;
	dynamic_class(node: ts.Node): boolean;
}

/** Responsibilities: _rest union rule classification_. **/
export interface RestUnionRuleContract {
	append_rule(node: ts.Node, context: RuleContextContract): void;
}

/** Responsibilities: _source-qualified callable symbol lookup_. **/
export interface CallableSymbolIndexContract {
	types_named(name: string, source_file: string): AstTypeMemberRecord[];
	type_members(type_name: string, source_file: string): string[];
	type_member_names(type_name: string, source_file: string): ReadonlySet<string>;
}
