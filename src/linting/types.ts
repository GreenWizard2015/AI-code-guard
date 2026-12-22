import type { DuplicateTypeShapesContract } from "src/analysis_protocols";
import type {
	RecoveredRuleContextInput,
	RecoveredSourceRecordInput,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { TypeScriptAstOptionsFactoryContract } from "src/model/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { ProjectNames, ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { LintFileNameContract } from "src/project_protocols";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import type { LintStageTimerContract, SyntaxContract } from "src/shared_services_protocols";
import type {
	AstPropertyBindingIndexContract,
	AstPropertySourceIndexContract,
	ProjectSourceIOContract,
} from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import type {
	AstClassNode,
	AstLanguage,
	AstParseIssue,
	AstPythonImport,
	AstReferenceAlias,
	LineDepth,
	NamedLine,
	NamedShape,
	NamedSymbol,
	NormalizedAstFile,
} from "src/types";
import type { TestPathKind } from "src/types";
import type { AstCallableNode } from "src/types";
import type { TypeScriptPrecomputedRuleResultsStateContract } from "src/typescript_analysis_protocols";
import type { CallableTypeScriptRuleOperation } from "src/typescript_analysis_types";
import type { TypeScriptAstFileContract, TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _preferred visible declaration_. **/
export type PreferredVariableDeclaration = {
	found: boolean;
	declaration: ts.Node;
	scope_index: number;
};

export type TypeScriptVariableDeclarationsByName = Map<string, ts.VariableDeclaration[]>;

export type PythonTypeCheckingLine = {
	readonly line: string;
	readonly current_indent: number;
};

export type PythonUsageLine = {
	readonly line: string;
	readonly active_indent: number;
};

/** Responsibilities: _source-file rule analysis input_. **/
export type SourceFileAnalysisContext = {
	readonly source_file: ts.SourceFile;
};

export type PythonOperationInput = {
	callables: AstCallableNode[];
	methods: AstCallableNode[];
	attribute_accesses: LineDepth[];
	private_accesses: { line: number }[];
	repeated_branches: { line: number }[];
	functions: AstCallableNode[];
	parse_issues: AstParseIssue[];
	named_symbols: NamedSymbol[];
	symbol_references: NamedLine[];
};

/** Responsibilities: _complete Python rule input_. **/
export type PythonProjectTypeNames = {
	readonly classes: ReadonlySet<string>;
	readonly protocols: ReadonlySet<string>;
	readonly types: ReadonlySet<string>;
	readonly type_aliases: ReadonlySet<string>;
};

export type PythonRuleSource = {
	readonly text: string;
	readonly classes: AstClassNode[];
	readonly type_declarations: NamedLine[];
	readonly functions: AstCallableNode[];
	readonly reference_aliases: AstReferenceAlias[];
	readonly python_imports: AstPythonImport[];
};

export type PythonRuleProjectContext = {
	readonly classes: ReadonlySet<string>;
	readonly protocols: ReadonlySet<string>;
	readonly types: ReadonlySet<string>;
	readonly type_aliases: ReadonlySet<string>;
	readonly suppress_short_class: boolean;
	readonly production_import_names: ReadonlySet<string>;
};

export type PythonRuleInput = {
	readonly violations: ViolationContract[];
	readonly file_name: LintFileNameContract;
	readonly source_file: string;
	readonly source: PythonRuleSource;
	readonly operations: PythonOperationInput;
	readonly project: PythonRuleProjectContext;
};

/** Responsibilities: _TypeScript scanner input_. **/
export type TypeScriptScannerInput = {
	file_name: LintFileNameContract;
	text: string;
	ast_file: TypeScriptAstFileContract;
	traversal: TypeScriptAstTraversalContract;
	stage_timer: LintStageTimerContract;
};

export type CodingRuleLinterOptions = {
	filesystem_fallback: boolean;
	apply_source_filters: boolean;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	path_adapter: NodePathAdapterProtocol;
};

/** Responsibilities: _recovered source rule context_, _source record resolution_. **/
export interface RecoveredSourceRuleContextContract {
	source_record_for(
		record_input: RecoveredSourceRecordInput,
		source_resolver: SourceFileResolverContract,
	): LintSourceRecordData;
	context_for(input: RecoveredRuleContextInput): RuleContextContract;
}

/** Responsibilities: _recovered source rule analysis_. **/
export interface RecoveredSourceRuleAnalyzerContract {
	analyze(input: RecoveredRuleContextInput): ViolationContract[];
}

export type RecoveredSourceRuleAnalyzerOptions = {
	readonly registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	readonly typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly apply_source_filters: boolean;
	readonly context: RecoveredSourceRuleContextContract;
};

/** Responsibilities: _coding-rule linter composition_. **/
export type CodingRuleLinterCreationOptions = {
	rule_scope: TypeScriptRuleScopeContract;
	project_root: string;
	source_io: ProjectSourceIOContract;
	project_names: ProjectNames;
	map_cache: SourceFileMapResolverCacheContract;
	ast_options_factory: TypeScriptAstOptionsFactoryContract;
	syntax: SyntaxContract;
	duplicate_type_shapes: DuplicateTypeShapesContract;
	property_bindings: AstPropertyBindingIndexContract;
	options: CodingRuleLinterOptions;
};

/** Responsibilities: _recovered TypeScript rule analysis composition_. **/
export type TypeScriptCodingRulesOptions = {
	syntax: SyntaxContract;
	ast_options_factory: TypeScriptAstOptionsFactoryContract;
	recovered_source_analyzer: RecoveredSourceRuleAnalyzerContract;
};

/** Responsibilities: _pytest test settings_. **/
export type PytestSettings = {
	readonly testpaths: readonly string[];
	readonly python_files: readonly string[];
	readonly python_classes: readonly string[];
};

export type TypeScriptShapeCollection = { source_file: ts.SourceFile; shapes: readonly NamedShape[] };
export type TypeScriptIndexedShapeCollection = { source_file: ts.SourceFile; shape_nodes: readonly ts.Node[] };
export type SourceTraversalMap = WeakMap<ts.SourceFile, TypeScriptAstTraversalContract>;
export type RuleScopeTraversalMap = WeakMap<TypeScriptRuleScopeContract, SourceTraversalMap>;

/** Responsibilities: _scope capability_, _project analysis access_. **/
export interface TypeScriptRuleScopeContract {
	project_scope(): boolean;
	project_analysis(): ProjectSourceAnalysisOptionsContract;
	source_files(language: AstLanguage): readonly LintSourceRecordData[];
}

export type TypeScriptRuleContextOptions = {
	stage_timer: LintStageTimerContract;
	normalized_ast: NormalizedAstFile;
	project_names: ProjectNames;
	rule_scope: TypeScriptRuleScopeContract;
	source_resolver: SourceFileResolverContract;
	module_exports: TypeScriptModuleExportsContract;
	source_index: AstPropertySourceIndexContract;
	traversal: TypeScriptAstTraversalContract;
	precomputed_rule_results: TypeScriptPrecomputedRuleResultsStateContract;
};

/** Responsibilities: _rule source state_. **/
export type RuleSourceState = {
	file: string;
	source_file: ts.SourceFile;
	normalized_ast: NormalizedAstFile;
	test_file: boolean;
	path_kinds: ReadonlySet<TestPathKind>;
};
/** Responsibilities: _rule project state_. **/
export type RuleProjectState = {
	project_names: ProjectNames;
	rule_scope: TypeScriptRuleScopeContract;
};
/** Responsibilities: _rule analysis services_. **/
export type RuleAnalysisState = {
	stage_timer: LintStageTimerContract;
	traversal: TypeScriptAstTraversalContract;
	source_resolver: SourceFileResolverContract;
	module_resolver: TypeScriptModuleExportsContract;
	source_index: AstPropertySourceIndexContract;
};
/** Responsibilities: _node diagnostic collection_, _rule message parameters_. **/
export interface RuleNodeDiagnosticContextContract {
	append_rule(rule_id: string): void;
	append_parameterized_rule(rule_id: string, parameters: RuleParametersContract): void;
	append_diagnostic_rule(rule: RuleContract): void;
}
/** Responsibilities: _rule source state_, _project scope_, _analysis services_. **/
export type RuleContextState = {
	source: RuleSourceState;
	project: RuleProjectState;
	analysis: RuleAnalysisState;
};

/** Responsibilities: _rule context state_, _cached diagnostics_. **/
export interface RuleContextContract {
	state(): RuleContextState;
	for_node(node: ts.Node): RuleNodeDiagnosticContextContract;
	append_violation(violation: ViolationContract): void;
	cached_rule_results(rule: string, node: ts.Node, operation: CallableTypeScriptRuleOperation): boolean;
}
/** Responsibilities: _source file rule application_. **/
export interface TypeScriptSourceRuleContract {
	append(context: RuleContextContract): void;
}
