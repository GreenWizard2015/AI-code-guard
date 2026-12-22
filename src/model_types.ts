import type { ASTVerifierRegistryContract } from "src/ast_verifier_protocols";
import type { AstCacheAst } from "src/cache_types";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { IOContract } from "src/io/protocols";
import type { TaskReportDiagnosticScope } from "src/model/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectNames } from "src/project_analysis_types";
import type { LintFileNameContract } from "src/project_protocols";
import type { PythonClassDeclarationsIndexContract } from "src/python_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { CacheStatistic, LintStageDuration } from "src/runtime_types";
import type { LintProjectContextContract, LintStageTimerContract, SyntaxContract } from "src/shared_services_protocols";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { ProjectSourcePythonContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import type { AstLanguage, AstSourceSpan, NamedLine, NormalizedAstFile } from "src/types";
import type { AstClassNode } from "src/types";
import type { AstStatementNode } from "src/types";
import type { TypeScriptAstFileContract, TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";
export type NamedDeclaration = { name: string; line: number; has_self: boolean };
export type LineViolation = { line: number };
export type SimpleViolationGroup = { items: LineViolation[]; rule_id: string };
export type PythonLintInput = {
	file_name: LintFileNameContract;
	source_file: string;
	text: string;
	project_class_names: ReadonlySet<string>;
	python_class_names: ReadonlySet<string>;
	project_protocol_names: ReadonlySet<string>;
	project_type_names: ReadonlySet<string>;
	project_alias_names: ReadonlySet<string>;
	normalized_ast: NormalizedAstFile;
};
export type PythonProjectNames = {
	project_class_names: ReadonlySet<string>;
	project_protocol_names: ReadonlySet<string>;
	project_type_names: ReadonlySet<string>;
	project_alias_names: ReadonlySet<string>;
};
export type PythonTestFramework = "pytest" | "unittest";
export type TestFrameworkFile = { source: LintSourceRecordData; framework: PythonTestFramework };

export type FileLinterProjectOptions = {
	repo_root: string;
	path_adapter: NodePathAdapterProtocol;
	project_names: ProjectNames;
	context: LintProjectContextContract;
	stage_timer: LintStageTimerContract;
	cache_enabled: boolean;
	file_io: IOContract;
	syntax: SyntaxContract;
	python_class_index: PythonClassDeclarationsIndexContract;
	python_import_index: PythonImportFileIndexContract;
};

export type FileLinterScannerOptions = {
	apply_source_filters: boolean;
	ignored_source_registry: ASTVerifierRegistryContract;
	source_map_cache: SourceFileMapResolverCacheContract;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};

export type FileLinterOptions = {
	project: FileLinterProjectOptions;
	scanner: FileLinterScannerOptions;
};
export type RemainingViolationOptions = {
	violations: ViolationContract[];
	source: LintSourceRecordData;
	file: string;
	text: string;
	python: boolean;
	stage_timer: LintStageTimerContract;
};
export type SourceTextAnalysisOptions = {
	readonly file: string;
	readonly text: string;
	readonly language: AstLanguage;
	readonly test_file: boolean;
	readonly docstring_spans: readonly AstSourceSpan[];
};
/** Responsibilities: _scanner module scope_. **/
export type TypeScriptScannerModuleScope = {
	readonly module_resolver: TypeScriptModuleResolverContract;
	readonly project_files: ReadonlySet<string>;
};
/** Responsibilities: _TypeScript scanner source inputs_. **/
export type TypeScriptScannerOptionsSource = {
	readonly file_name: LintFileNameContract;
	readonly text: string;
	readonly ast_file: TypeScriptAstFileContract;
	readonly traversal: TypeScriptAstTraversalContract;
	readonly stage_timer: LintStageTimerContract;
};

/** Responsibilities: _TypeScript scanner options_. **/
export type TypeScriptScannerOptions = {
	readonly source: TypeScriptScannerOptionsSource;
	readonly names: TypeScriptScannerNames;
	readonly project_name_inventory: ReadonlySet<string>;
	readonly module_scope: TypeScriptScannerModuleScope;
};
export type TypeScriptScannerNames = {
	readonly project_class_names: ReadonlySet<string>;
	readonly typescript_class_names: ReadonlySet<string>;
	readonly project_interface_names: ReadonlySet<string>;
	readonly project_type_names: ReadonlySet<string>;
	readonly project_alias_names: ReadonlySet<string>;
	readonly project_contract_names: ReadonlySet<string>;
	readonly project_boundary_types: ReadonlySet<string>;
	readonly project_boundary_contracts: ReadonlySet<string>;
};

export type PerformanceReportOptions = {
	root: string;
	files: readonly string[];
	durations: readonly LintStageDuration[];
	cache_statistics: readonly CacheStatistic[];
};

/** Responsibilities: _responsibility documentation values_. **/
export type ResponsibilityValues = {
	readonly present: boolean;
	readonly values: readonly string[];
	readonly format_valid: boolean;
};
export type CodeClass = {
	key: string;
	file: string;
	line: number;
	name: string;
	dependencies: string[];
	language: AstLanguage;
};
export type ImportedSymbol = { file: string; name: string };
export type CodeClassByName = Map<string, CodeClass>;
export type CodeClassesByFile = Map<string, CodeClassByName>;
export type ImportedSymbolByName = Map<string, ImportedSymbol>;
export type ImportedSymbolsByFile = Map<string, ImportedSymbolByName>;
export type ClassGraph = {
	classes: Map<string, CodeClass>;
	classes_by_file: CodeClassesByFile;
	imports_by_file: ImportedSymbolsByFile;
};
export type CompositionResult = { classes: CodeClass[]; imports: Map<string, ImportedSymbol> };
export type JestScopeBindingMap = Map<string, ts.Declaration>;
export type JestScopeBindingMaps = WeakMap<ts.Node, JestScopeBindingMap>;
export type JestScopeParents = WeakMap<ts.Node, ts.Node>;
export type JestNodeScopes = WeakMap<ts.Node, ts.Node>;
export type CallableJestExecutionConsumer = (node: ts.Node) => void;
export type TemporalFieldEffect = { read: boolean; write: boolean };
export type BooleanCallTarget = { name: string };
export type CallableBodyKind = "unsupported" | "expression" | "declaration";
export type ObjectPropertyIndex = ReadonlyMap<string, ts.PropertyAssignment>;
export type StaticExpressionValueMap = ReadonlyMap<string, string>;
export type StaticExpressionScopeValues = ReadonlyMap<ts.Node, StaticExpressionValueMap>;
export type StaticKeyCollectionState = {
	values: Map<string, string>;
	objects: Map<string, ts.ObjectLiteralExpression>;
};
export type PythonAssignment = { line: number; name: string; simple_alias: boolean; destructured: boolean };
export type ReturnViolationContext = {
	violations: ViolationContract[];
	file: string;
	candidates: PythonAssignment[];
	kind: PythonAssignmentKind;
	name: string;
};
type PythonAssignmentKind = "assignment" | "return" | "other";
export type StatementContext = {
	violations: ViolationContract[];
	file: string;
	candidates: PythonAssignment[];
	statement: AstStatementNode;
};
export type Assignment = {
	line: number;
	name: string;
	initializer: ts.Expression;
	simple_alias: boolean;
	destructured: boolean;
};
export type AssignmentDetails = {
	name: string;
	initializer: ts.Expression;
	simple_alias: boolean;
	destructured: boolean;
};

export type TaskFileSelection = {
	files: string[];
	violations: ViolationContract[];
	visibility: TaskViolationVisibility;
};

export type TaskFileFixPlanRow = {
	path: string;
	scope_category: string;
	in_batch_rules: string;
	deferred_rules: string;
	suppressed_diagnostics: string;
	batch_status: string;
};

export type TaskViolationSuppression = {
	violation: ViolationContract;
	scope: TaskReportDiagnosticScope;
	suppressor_path: string;
};

export type TaskViolationVisibility = {
	visible: ViolationContract[];
	suppressed: TaskViolationSuppression[];
};

export type HookToolInput = {
	command: string;
	file_path: string;
	path: string;
	workdir: string;
	shell: string;
	login: boolean;
};

export type HookPayload = {
	event: string;
	hook_event_name: string;
	stop_hook_active: boolean;
	tool_name: string;
	tool_input: HookToolInput;
	cwd: string;
	review_stage: string;
	review_prefix: string;
	review_start_ms: number;
};

export type HookDecision = { allowed: boolean; reason: string };

export type ParsedClassFile = { file: string; ast: NormalizedAstFile };
export type ClassDefinition = { file: string; node: AstClassNode };
export type ViolationContent = { rule_id: string; parameters: RuleParametersContract };
export type StructuralDeclarationKind = "interface" | "protocol";
export type DirectoryFileViolationOptions = {
	violations: ViolationContract[];
	file: string;
	text: string;
	classes: readonly AstClassNode[];
	docstring_spans: readonly AstSourceSpan[];
	normalized_ast: NormalizedAstFile;
	unique_code_category: boolean;
};
export type DirectoryTestSourceCounts = { test_count: number; production_count: number };
export type DirectorySourceAnalysis = {
	source_directories: Map<string, string[]>;
	test_production_violations: ViolationContract[];
};
export type DirectorySourceAnalysisInput = { files: readonly string[]; diagnostic_root: string };
export type TestSourceViolationInput = {
	directory_counts: ReadonlyMap<string, DirectoryTestSourceCounts>;
	diagnostic_root: string;
};
export type SubdirectoryViolationInput = {
	directory: string;
	diagnostic_root: string;
	source_directory_children: ReadonlySourceDirectoryChildren;
};
export type DirectoryViolationContext = {
	directory_sources: ReadonlyMap<string, readonly string[]>;
	source_directory_children: ReadonlySourceDirectoryChildren;
	repo_root: string;
	class_counts: ReadonlyMap<string, readonly AstClassNode[]>;
	source_asts: ReadonlyMap<string, NormalizedAstFile>;
};
export type SourceDirectoryChildNames = Set<string>;
export type SourceDirectoryChildMap = Map<string, SourceDirectoryChildNames>;
export type ReadonlySourceDirectoryChildNames = ReadonlySet<string>;
export type ReadonlySourceDirectoryChildren = ReadonlyMap<string, ReadonlySourceDirectoryChildNames>;
export type ClassField = { line: number; name: string; value_name: string };
export type PythonClassFieldReference = { class_node: AstClassNode; field: ClassField };
export type PythonClassSummaryOptions = {
	violations: ViolationContract[];
	file: string;
	lines: string[];
	parsed_indexes: number[];
	has_module_functions: boolean;
	has_implementation_classes: boolean;
	test_file: boolean;
	type_declarations: readonly NamedLine[];
};
export type SourceTextOccurrenceKind = "comment" | "string";
export type SourceTextOccurrence = { line: number; text: string; kind: SourceTextOccurrenceKind; column: number };
export type PythonQuoteDelimiter = "'" | '"';
export type PythonFStringExpressionState = {
	depth: number;
	quote: string;
	escaped: boolean;
};
export type PythonFStringCharacterTransition = {
	escaped: boolean;
	quote: string;
};
export type PythonSourceTextScanState = {
	line: string;
	line_number: number;
	index: number;
	parts: string[];
	active: boolean;
	delimiter: PythonQuoteDelimiter;
	triple: boolean;
	formatted: boolean;
	literal_column: number;
};

export type AstCacheRecord = {
	cache_version: number;
	project_identity: string;
	source_file: string;
	source_hash: string;
	ast: AstCacheAst;
};
export type ViolationCounts = {
	files: number;
	total: number;
};

export type UnresolvedSpecifierInput = {
	file: string;
	path: string;
	specifier: string;
	files: Set<string>;
	python: ProjectSourcePythonContract;
};
export type ProjectContextState = { available: boolean; value: LintProjectContextContract };
export type ProjectSourceOptions = {
	reporting_root: string;
	context_state: ProjectContextState;
	entry_files: readonly string[];
	path_adapter: NodePathAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};
export type UnusedSourceOptions = {
	root: string;
	source: ProjectSourceOptions;
};
