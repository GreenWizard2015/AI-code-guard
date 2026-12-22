import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { TypeScriptReferenceQuery, TypeScriptReferenceResolutionContract } from "src/model/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintFileNameContract } from "src/project_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptWorkerSourceFileAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptConfigTextReadResultContract } from "src/type_script_config_adapter_protocols";
import type { TypeScriptModuleResolutionContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _configuration result adaptation contract_. **/
export interface ProjectConfigTextReadResultAdapterProtocol extends TypeScriptConfigTextReadResultContract {
	text_present(): boolean;
	text(): string;
}

/** Responsibilities: _project configuration text state contract_. **/
export type ProjectConfigTextKind = "found" | "missing";

/** Responsibilities: _project configuration text state_. **/
export type ProjectConfigTextState = {
	readonly kind: ProjectConfigTextKind;
	readonly text: string;
};

export enum TestPathKind {
	TestFileName = 0,
	TestFile = 1,
	RootTestsFile = 2,
	TypeScriptTestFile = 3,
}

/** Responsibilities: _remaining violation dependencies_. **/
export type TypeScriptModulePathCatalogOptions = {
	readonly project_root: string;
	readonly shared_source_files: SourceFileResolverContract;
	readonly filesystem_fallback: boolean;
	readonly resolution: TypeScriptModuleResolutionContract;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly source_files: TypeScriptWorkerSourceFileAdapterProtocol;
};

export type TaskIssueFileViolationDetails = {
	messages: ReadonlySet<string>;
	hints: ReadonlySet<string>;
	single_violation: boolean;
};

export type CallableStageOperation<T> = () => T;
export type CallableOwnershipRequest = {
	class_node: AstClassNode;
	owner: string;
	method_name: string;
	definition_file: string;
	source_file: string;
	reference: AstCallableReference;
};
export type CallableOwnershipResolver = (request: CallableOwnershipRequest) => boolean;

type ClassMetricViolationKind = "class_size" | "short_class" | "class_methods";
type CallableMetricViolationKind = "short_function" | "short_method" | "long_function";
type LengthMetricViolationKind = "long_method" | "arguments";
export type MetricViolationKind = ClassMetricViolationKind | CallableMetricViolationKind | LengthMetricViolationKind;

export type Assignment = {
	line: number;
	name: string;
	initializer: ts.Expression;
	simple_alias: boolean;
	destructured: boolean;
};
export type NamedDeclaration = { name: string; line: number; has_self: boolean };
export type CallableRuleAppender = (node: ts.Node, rule_id: string) => void;
/** Responsibilities: _class field rule collection_. **/
export type ClassFieldRuleState = { requires_explicit_visibility: boolean; mutable: boolean };
export type TypeShapeCounts = {
	callables: number;
	data: number;
	methods: number;
};
export type PythonLintInput = {
	file_name: LintFileNameContract;
	source_file: string;
	text: string;
	project_class_names: ReadonlySet<string>;
	project_protocol_names: ReadonlySet<string>;
	project_type_names: ReadonlySet<string>;
	normalized_ast: NormalizedAstFile;
};
export type LintRunStatistics = {
	source_reads: number;
	typescript_parses: number;
	python_parses: number;
	source_records: number;
};
export type CallableNodeOptions = {
	name: string;
	owner: string;
	node: ts.SignatureDeclarationBase;
	visibility: AstVisibility;
	start: number;
	end: number;
};

/** Responsibilities: _instance alias reference resolution_. **/
export interface InstanceAliasResolversContract {
	resolve_reference(query: TypeScriptReferenceQuery): TypeScriptReferenceResolutionContract;
}
export type TypeScriptPropertySide = "instance" | "static";
export type TypeScriptPropertyAddress = {
	owner: string;
	property: string;
	side: TypeScriptPropertySide;
};

export type ParseLanguage = "python" | "typescript";
export type CallbackCounts = { readonly total: number; readonly inline: number };
export type CallbackKind = "none" | "typed" | "inline";
export type FieldTypeData = { readonly type: string; readonly type_kind: AstTypeKind };
export type CallableExpressionUnwrapper = (expression: ts.Expression) => ts.Expression[];
export type PropertyOwner = { property_name: string; owner: string };
export type CommentScanResult = { text: string; in_block_comment: boolean };
export type CommentScanOptions = { in_block_comment: boolean; python: boolean };
export type AstImportIssueFlags = { dynamic: boolean; nested: boolean; relative: boolean };
export type SourceRange = { start: number; end: number };
export type CommentSegment = {
	text: string;
	in_block_comment: boolean;
	result: CommentScanResult;
	complete: boolean;
};

export type ClassFieldFiles = { files: string[]; repo_root: string };
export type JestCallbackKind = "arrow" | "function" | "other";
export type JestSuite = {
	node: ts.CallExpression;
	body: ts.Block[];
	tests: ts.CallExpression[];
	nested: boolean;
};
export type DuplicateTypeShape = { readonly line: number; readonly names: readonly string[] };
export type NamedShape = { name: string; line: number; fields: string[]; base_names: readonly string[] };

export type AstVisibility = "public" | "protected" | "private";
type AstReferenceTypeKind = "named" | "generic" | "template";
export type AstTypeKind = "basic" | AstReferenceTypeKind;

export type AstArgumentUse = { name: string; count: number };
export type AstTypedArgument = {
	name: string;
	type: string;
	kind: AstTypeKind;
};
export type NamedLine = { line: number; name: string };
export type AstStatementNode = {
	kind: AstStatementKind;
	line: number;
	name: string;
	value_name: string;
	simple_alias: boolean;
	destructured: boolean;
};
type AstStatementKind = "assignment" | "return" | "other";
export type AstClassField = {
	line: number;
	name: string;
	value_name: string;
	type: string;
	type_kind: AstTypeKind;
	readonly: boolean;
	class_variable: boolean;
	class_scope: boolean;
	visibility: AstVisibility;
};
export type AstPythonImportName = { name: string; alias: string };
export type AstPythonImportKind = "import" | "from";
export type AstPythonImport = {
	line: number;
	kind: AstPythonImportKind;
	module: string;
	names: AstPythonImportName[];
};
export type TestTargetImport = { specifier: string; names: string[]; usage_count: number };
/** Responsibilities: _callable identity and source position_. **/
export type AstCallableIdentity = {
	name: string;
	owner: string;
	nested: boolean;
	start: number;
	end: number;
	visibility: AstVisibility;
};

/** Responsibilities: _callable size and control-flow measurements_. **/
export type AstCallableMetrics = {
	argument_count: number;
	lines: number;
	sloc: number;
	characters: number;
	control_flow_depth: number;
};

/** Responsibilities: _callable signature and body data_. **/
export type AstCallableSignature = {
	statements: AstStatementNode[];
	exception_bindings: string[];
	local_bindings: string[];
	parameter_types: string[];
	return_type: string;
	argument_uses: AstArgumentUse[];
	typed_arguments: AstTypedArgument[];
	untyped_parameters: string[];
};

/** Responsibilities: _callable test and exception behavior_. **/
export type AstCallableTestBehavior = {
	exception_only: boolean;
	has_unittest_assertion: boolean;
	unittest_assertion_alias: boolean;
	unittest_exception_only: boolean;
	test_exception_bypass: boolean;
	unittest_ending_valid: boolean;
	unittest_assertion_count: number;
};

/** Responsibilities: _callable declaration metadata_. **/
export type AstCallableDeclaration = {
	decorators: string[];
	parameterized_case_count: number;
	is_accessor: boolean;
	has_self: boolean;
};

/** Responsibilities: _callable analysis representation_. **/
export type AstCallableNode = {
	identity: AstCallableIdentity;
	metrics: AstCallableMetrics;
	signature: AstCallableSignature;
	test_behavior: AstCallableTestBehavior;
	declaration: AstCallableDeclaration;
};

export type AstClassNodeIdentity = {
	readonly name: string;
	readonly start: number;
	readonly end: number;
	readonly lines: number;
	readonly sloc: number;
};
export type AstClassNodeStructure = {
	readonly methods: AstCallableNode[];
	readonly interfaces: string[];
	readonly base_class_names: readonly string[];
	readonly dependencies: string[];
};
export type AstClassNodeClassification = {
	readonly extends_external_class: boolean;
	readonly is_data_class: boolean;
	readonly type_contract: boolean;
	readonly protocol: boolean;
};
export type AstClassNodeFieldAnalysis = {
	readonly callback_fields: number;
	readonly inline_callback_fields: number;
	readonly fields: AstClassField[];
	readonly untyped_fields: NamedLine[];
};
export type AstClassNode = {
	identity: AstClassNodeIdentity;
	structure: AstClassNodeStructure;
	classification: AstClassNodeClassification;
	field_analysis: AstClassNodeFieldAnalysis;
};
export type AstParseIssue = { line: number; message: string };
type AstImportTimingKind = "dynamic" | "nested" | "late";
type AstImportResolutionKind = "sys_path_mutation" | "relative";
export type AstImportKind = AstImportTimingKind | AstImportResolutionKind;
export type AstImportIssue = { line: number; kind: AstImportKind };
export type AstCodingIssue = { line: number; kind: string; name: string };
export type LineDepth = { line: number; depth: number };
export type LineOnly = { line: number };
export type AstCallableUse = {
	assigned_name: string;
	assigned_type_name: string;
	callee_name: string;
	receiver_name: string;
	receiver_constructor_name: string;
	deferred: boolean;
};
export type AstCallableReference = {
	name: string;
	kind: CallableReferenceKind;
	target_file: string;
	owner: string;
	caller_owner: string;
	is_call: boolean;
	dynamic: boolean;
	line: number;
	call_use: AstCallableUse;
};
export type CallableReferenceIdentity = { name: string; target_file: string };
export type CallableReferenceKind = "function" | "method";
export type NamedCallableKind = "function" | "method";
type NamedDataKind = "variable" | "field" | "type_field";
type NamedDeclarationKind = "constant" | "type_alias";
export type NamedSymbolKind = NamedCallableKind | NamedDataKind | NamedDeclarationKind;
export type NamedSymbol = {
	name: string;
	line: number;
	kind: NamedSymbolKind;
	is_module_constant: boolean;
	is_module_variable: boolean;
	visibility: AstVisibility;
	is_module_function: boolean;
};
export type AstLiteralReference = { value: string; line: number };
export type AstLiteralConstant = { value: string; name: string; line: number };
export type AstReferenceAlias = { name: string; target: string };
export type AstModuleInstance = { line: number; constructor: string };
export type AstTypeMemberRecord = Map<string, string>;
export type AstTypeMembers = Map<string, AstTypeMemberRecord>;
export type AstTypeMemberSerialized = { name: string; type: string };
export type AstTypeMemberSerializedGroup = { name: string; members: AstTypeMemberSerialized[] };
export type AstTypeMembersSerialized = AstTypeMemberSerializedGroup[];
export type AstSourceSpan = {
	start_line: number;
	start_column: number;
	end_line: number;
	end_column: number;
};
export type FunctionCount = { count: number; first_line: number };
type AstResponsibilityOwnerKind = "class" | "interface" | "record";
type AstResponsibilityCallableKind = "method" | "function";
export type AstResponsibilityKind = AstResponsibilityOwnerKind | AstResponsibilityCallableKind;
export type AstResponsibilityTarget = {
	kind: AstResponsibilityKind;
	name: string;
	line: number;
	documentation: string;
};
export type AstLanguage = "python" | "typescript";
export type ImportedFunction = { source_file: string; source_name: string };

/** Responsibilities: _normalized AST source declarations_. **/
export type NormalizedAstSource = {
	readonly language: AstLanguage;
	readonly classes: AstClassNode[];
	readonly functions: AstCallableNode[];
	readonly parse_issues: AstParseIssue[];
	readonly import_issues: AstImportIssue[];
	readonly coding_issues: AstCodingIssue[];
	readonly python_imports: AstPythonImport[];
};

/** Responsibilities: _normalized AST symbols and references_. **/
export type NormalizedAstSymbolReferences = {
	readonly attribute_accesses: LineDepth[];
	readonly named_symbols: NamedSymbol[];
	readonly type_declarations: NamedLine[];
	readonly reference_aliases: AstReferenceAlias[];
	readonly symbol_references: NamedLine[];
	readonly literal_references: AstLiteralReference[];
	readonly literal_constants: AstLiteralConstant[];
	readonly call_references: AstCallableReference[];
	readonly type_members: AstTypeMembers;
};

/** Responsibilities: _normalized AST control-flow and module instances_. **/
export type NormalizedAstControlFlow = {
	readonly private_accesses: LineOnly[];
	readonly repeated_branches: LineOnly[];
	readonly module_instances: AstModuleInstance[];
};

/** Responsibilities: _normalized AST module declarations_. **/
export type NormalizedAstModuleDeclarations = {
	readonly module_constant_spans: AstSourceSpan[];
	readonly module_type_spans: AstSourceSpan[];
	readonly module_protocol_spans: AstSourceSpan[];
	readonly python_exports: string[];
	readonly python_callable_count: FunctionCount;
	readonly python_main_guard: boolean;
	readonly docstring_spans: AstSourceSpan[];
	readonly responsibility_targets: AstResponsibilityTarget[];
};

/** Responsibilities: _AST file model_. **/
export type NormalizedAstFile = {
	source: NormalizedAstSource;
	references: NormalizedAstSymbolReferences;
	control_flow: NormalizedAstControlFlow;
	module_declarations: NormalizedAstModuleDeclarations;
};

export enum RuleParameterName {
	BaseName = "base_name",
	Callable = "callable",
	Candidates = "candidates",
	Chain = "chain",
	ClassName = "class_name",
	Constant = "constant",
	Count = "count",
	Depth = "depth",
	ExpectedName = "expected_name",
	Extension = "ext",
	Field = "field",
	FieldName = "field_name",
	FieldPolicy = "field_policy",
	FileWord = "file_word",
	Framework = "framework",
	Guidance = "guidance",
	Importers = "importers",
	Issue = "issue",
	Kind = "kind",
	Label = "label",
	Language = "language",
	Members = "members",
	Message = "message",
	Module = "module",
	Name = "name",
	Names = "names",
	Noun = "noun",
	Operation = "operation",
	Parameters = "parameters",
	PlacementMessage = "placement_message",
	Prefix = "prefix",
	ProductionCount = "production_count",
	Reason = "reason",
	Size = "size",
	Specifier = "specifier",
	Subject = "subject",
	Suggestions = "suggestions",
	Support = "support",
	Target = "target",
	TestCount = "test_count",
	Type = "type",
	Visibility = "visibility",
	WordCount = "word_count",
}
