import type { SharedParameterTypeSource } from "src/metrics/types";
import type {
	AstCallableNode,
	AstClassNode,
	ImportedFunction,
	NamedLine,
	NamedSymbol,
	NormalizedAstFile,
} from "src/model/ast/normalized_ast_types";
import type { CodeClass } from "src/model_types";
import type { TypeScriptModuleSymbolReference } from "src/module-resolution/types";
import type { ProjectNames, ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintProjectContextContract, LintStageTimerContract } from "src/shared_services_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TestFileViolationCollectorContract } from "src/testing_protocols";
import type { RuleContextContract, RuleContextState } from "src/types";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _variable binding lookup_, _primitive classification_. **/
export interface TypeScriptVariableBindingContract {
	declaration(name: string, reference: ts.Node): ts.Node;
	primitive(name: string, reference: ts.Node): boolean;
}

/** Responsibilities: _imported function alias lookup_, _imported function name collection_. **/
export interface TypeScriptImportedFunctionAliasesContract {
	imported_function_aliases(source_file: ts.SourceFile): Map<string, ImportedFunction>;
	imported_function_names(imports: ReadonlyMap<string, ImportedFunction>): ReadonlySet<string>;
}

/** Responsibilities: _call alias candidate state_. **/
export type TypeScriptCallAliasCandidate = {
	readonly aliases: Map<string, string>;
	readonly name: string;
	readonly initializer: ts.Expression;
};

/** Responsibilities: _membership alias resolution state_. **/
export type TypeScriptMembershipAliasScope = {
	readonly names: Set<string>;
	readonly object_aliases: Map<string, ts.ObjectLiteralExpression>;
	readonly source_file: ts.SourceFile;
};

export type CallableTypeScriptNodeVisitor = (body: ts.Node) => void;

export type CallableTypeScriptRuleOperation = () => void;

export type CallableCallReferenceVisitor = (node: ts.Node, owner: string) => void;

/** Responsibilities: _AST node verification inputs_. **/
export type TypeScriptNodeVerificationRequest = {
	readonly node: ts.Node;
	readonly context: RuleContextContract;
};

/** Responsibilities: _new expression rule verification input_. **/
export type TypeScriptNewExpressionVerificationRequest = {
	readonly node: ts.NewExpression;
	readonly context: RuleContextContract;
};

/** Responsibilities: _source AST verification phases_. **/
export type TypeScriptSourceVerificationRequest = {
	readonly source_root: ts.Node;
	readonly context: RuleContextContract;
	readonly stage_timer: LintStageTimerContract;
};

/** Responsibilities: _visible variable declaration criteria_. **/
export type VisibleVariableDeclarationQuery = {
	readonly declarations: readonly ts.VariableDeclaration[];
	readonly scopes: readonly ts.Node[];
	readonly reference: ts.Node;
};

/** Responsibilities: _TypeScript node rule application_. **/
/** Responsibilities: _function type rule input_. **/
export type TypeScriptFunctionTypeRuleRequest = {
	readonly node: ts.FunctionTypeNode;
	readonly owner: ts.Node;
	readonly context: RuleContextContract;
	readonly callable_alias: boolean;
};

export type CallableTypeScriptNodeVerifier = (request: TypeScriptNodeVerificationRequest) => void;

export type ConstructorLocalValues = {
	declarations: ts.VariableDeclaration[];
	assignments: ts.BinaryExpression[];
};
export type ProjectViolationsByFile = ReadonlyMap<string, readonly ViolationContract[]>;
export type DirectoryRuleContext = {
	readonly analysis: ProjectSourceAnalysisOptionsContract;
	readonly owner: LintSourceRecordData;
	readonly files: string[];
};
export type CallableProjectViolationCollector = () => readonly ViolationContract[];
export type ProjectBoundaryNameSets = {
	readonly project_class_names: ReadonlySet<string>;
	readonly allowed_contracts: ReadonlySet<string>;
	readonly forbidden_project_types: ReadonlySet<string>;
};
export type ProjectBoundaryNamesByProject = WeakMap<ProjectNames, ProjectBoundaryNameSets>;
export type CallableAstScopePredicate = (node: ts.Node) => boolean;
export type NestedDeclarationLines = { classes: number[]; types: number[] };
export type ObjectReturnNodes = {
	readonly aliases: ts.TypeAliasDeclaration[];
	readonly returns: ts.ReturnStatement[];
};
export type FiniteVariantSourceNodes = {
	readonly declarations: ts.Node[];
	readonly switches: ts.SwitchStatement[];
};
export type ExceptionClassSummary = { readonly count: number; readonly line: number };
export type ImplementationClassSummary = { readonly count: number; readonly second_class_line: number };
export type TopLevelRuleInput = {
	readonly context: RuleContextContract;
	readonly module_functions_present: boolean;
	readonly exception_summary: ExceptionClassSummary;
	readonly implementation_summary: ImplementationClassSummary;
};
export type ClassLineMap = ReadonlyMap<number, readonly AstClassNode[]>;
export type CallableLineMap = ReadonlyMap<number, readonly AstCallableNode[]>;
export type ProjectViolationsByScope = WeakMap<ProjectSourceAnalysisOptionsContract, ProjectViolationsByFile>;
export type ProjectContextViolationsByScope = WeakMap<LintProjectContextContract, ProjectViolationsByFile>;
export type LineNumbers = Set<number>;
export type DictionaryNames = ReadonlySet<string>;
export type ImportLineIndex = WeakMap<RuleContextContract, LineNumbers>;
export type DictionaryNameIndex = WeakMap<ts.SourceFile, DictionaryNames>;

/** Responsibilities: _dictionary type lookup_. **/
export interface DictionaryTypeIndexContract {
	type_aliases(
		alias_source: ts.SourceFile,
		declarations: readonly ts.TypeAliasDeclaration[],
	): readonly ts.TypeAliasDeclaration[];
	contains_dictionary_type(type: ts.TypeNode, names: ReadonlySet<string>): boolean;
	dictionary_types(alias_source: ts.SourceFile, declarations: readonly ts.TypeAliasDeclaration[]): ReadonlySet<string>;
}

/** Responsibilities: _numeric expression evaluation_. **/
export interface TypeScriptNumericExpressionEvaluatorContract {
	unwrap(source_expression: ts.Expression): ts.Expression;
	value(source_expression: ts.Expression): number;
}

export type TypeScriptClassMetricsSourceInput = {
	readonly source_file: ts.SourceFile;
	readonly normalized_ast: NormalizedAstFile;
	readonly declarations: readonly ts.Node[];
};
export type TypeScriptClassMetricsBuildInput = {
	readonly context_state: RuleContextState;
	readonly source_input: TypeScriptClassMetricsSourceInput;
};
export type TypeScriptClassMetricsSource = {
	readonly classes_by_position: ReadonlyMap<number, AstClassNode>;
	readonly inherited_state_nodes: InheritedStateNodes;
	readonly runtime_class_count: number;
	readonly suppress_short_class: boolean;
};

/** Responsibilities: _class metric source indexing_. **/
export interface TypeScriptClassMetricsSourceIndexContract {
	source_metrics(
		cache_context: RuleContextContract,
		source_input: TypeScriptClassMetricsSourceInput,
	): TypeScriptClassMetricsSource;
}

export type ProjectClassMetricsState = {
	readonly inherited_state_nodes: InheritedStateNodes;
	readonly runtime_class_count: number;
};
export type TypeScriptClassMetricsTarget = {
	readonly declaration: ts.Node;
	readonly node: AstClassNode;
	readonly source_metrics: TypeScriptClassMetricsSource;
};
export type TypeScriptHiddenGlobalStateMutationRequest = {
	readonly context: RuleContextContract;
	readonly mutation: ts.Node;
};
export type TypeScriptHiddenGlobalStateReadRequest = { readonly context: RuleContextContract };
export type TypeScriptHiddenGlobalStateReportRequest = {
	readonly context: RuleContextContract;
	readonly nodes: readonly ts.Node[];
};

/** Responsibilities: _hidden global-state indexing_. **/
export interface TypeScriptHiddenGlobalStateIndexContract {
	append_mutation(request: TypeScriptHiddenGlobalStateMutationRequest): void;
	take_mutations(request: TypeScriptHiddenGlobalStateReadRequest): ts.Node[];
	report_shared_state(request: TypeScriptHiddenGlobalStateReportRequest): void;
}

/** Responsibilities: _global collection declaration lookup_. **/
export interface TypeScriptGlobalCollectionRegistryContract {
	binding(reference: ts.Identifier): string;
	append_collection_declarations(statement: ts.VariableStatement, source_file: ts.SourceFile): void;
	reset_source(): void;
	reported_line(name: string, source_file: ts.SourceFile): number;
}

/** Responsibilities: _global collection reference behavior_. **/
export interface TypeScriptGlobalCollectionReferenceContract {
	name(): string;
	parameter_shadowed(): boolean;
	variable_bindings(
		cache: WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>,
		declaration_index: TypeScriptVariableDeclarationIndexContract,
	): TypeScriptVariableBindingContract;
	matches_declaration(bindings: TypeScriptVariableBindingContract, expected: ts.VariableDeclaration): boolean;
}

export type CallableNodePredicate = (node: ts.Node) => boolean;
export type ClassByPosition = ReadonlyMap<number, CodeClass>;
export type ClassCacheBySource = WeakMap<ts.SourceFile, ClassByPosition>;
export type InheritedStateNodes = ReadonlySet<string>;

/** Responsibilities: _project inherited-state collection_. **/
export interface TypeScriptInheritedStateClassNamesContract {
	collect(scope: ProjectSourceAnalysisOptionsContract): InheritedStateNodes;
}

export type InheritedStateCache = WeakMap<ProjectSourceAnalysisOptionsContract, InheritedStateNodes>;
export type InheritedStateTraversal = {
	readonly dependents: ReadonlyMap<string, readonly string[]>;
	readonly inherited_names: Set<string>;
	readonly pending: string[];
	readonly stateful_names: Set<string>;
};
export type InheritedStateImportBinding = {
	readonly symbol: TypeScriptModuleSymbolReference;
	readonly namespace: boolean;
};
export type InheritedStateModuleContext = {
	readonly source_file: ts.SourceFile;
	readonly imports: Map<string, InheritedStateImportBinding>;
};
export type InheritedStateImportScope = { readonly module_file: string; readonly module: InheritedStateModuleContext };
export type InheritedStateDeclaration = {
	readonly node: AstClassNode;
	readonly symbol_id: string;
	readonly base_symbol_ids: readonly string[];
	readonly syntax_node: ts.Node;
};
export type NamingIndex = {
	readonly symbols: ReadonlyMap<string, readonly NamedSymbol[]>;
	readonly declarations: ReadonlyMap<string, readonly NamedLine[]>;
	readonly classes: readonly AstClassNode[];
};
export type NamingCandidates = { symbols: NamedLine[]; declarations: NamedLine[] };
export type NamingMatches = { symbols: NamedSymbol[]; declarations: NamedLine[] };
export type NamingScope = { file: string; classes: readonly AstClassNode[] };
export type TypeScriptProjectTestRules = {
	readonly collector: TestFileViolationCollectorContract;
	readonly sources: ReadonlyMap<string, LintSourceRecordData>;
};
export type TypeScriptClassDeclarationAnalysis = {
	readonly request: TypeScriptNodeVerificationRequest;
	readonly state: RuleContextState;
	readonly declaration: AstClassNode;
};
export type ProjectTypeSources = ReadonlyMap<string, SharedParameterTypeSource>;
export type TypeScriptSharedParameterTypeIndex = ReadonlyMap<string, SharedParameterTypeSource>;
export type ProjectFunctionAnalysisRequest = {
	readonly scope: ProjectSourceAnalysisOptionsContract;
	readonly project_types: ReadonlySet<string>;
};
export type ModuleFunctionAnalysis = {
	readonly sources: readonly LintSourceRecordData[];
	readonly type_sources: ProjectTypeSources;
	readonly project_types: ReadonlySet<string>;
};
export type ClassParameterAnalysis = {
	readonly node: ts.Node;
	readonly context: RuleContextContract;
	readonly source_file: ts.SourceFile;
	readonly normalized_ast: NormalizedAstFile;
	readonly file: string;
	readonly test_file: boolean;
	readonly project_types: ReadonlySet<string>;
};
