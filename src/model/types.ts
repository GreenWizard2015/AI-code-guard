import type { StringSetMap } from "src/analysis_types";
import { MODULE_CLASS_KIND, MODULE_INTERFACE_KIND, MODULE_ROOT_KIND } from "src/constants";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptClassCallableNodesContract, TypeScriptPropertyStateContract } from "src/model/protocols";
import type { TypeScriptStatementSlocContract } from "src/model/protocols";
import type { TypeScriptInstanceBindingNamesContract, TypeScriptInstanceBindingsContract } from "src/model/protocols";
import type { TypeScriptStoredBindAliasContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstNodeObserverRegistryContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { DeclarationPredicatesContract } from "src/parser/analysis/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableSourceLineResolver } from "src/runtime_types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { StaticExpressionValuesContract, SyntaxContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { SourceFileDeclarationMap, TypeScriptTreeMetadata } from "src/source_types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	AstCallableReference,
	AstClassField,
	AstClassNode,
	AstClassNodeClassification,
	AstClassNodeFieldAnalysis,
	AstClassNodeStructure,
	AstImportIssue,
	AstLiteralConstant,
	AstLiteralReference,
	AstParseIssue,
	AstReferenceAlias,
	AstResponsibilityTarget,
	AstSourceSpan,
	AstTypeKind,
	AstTypeMembers,
	AstVisibility,
	LineDepth,
	NamedLine,
	NamedSymbol,
} from "src/types";
import type { AstCallableNode } from "src/types";
import type { ImportedFunction } from "src/types";
import type {
	TypeScriptClassFieldMetadataContract,
	TypeScriptClassMembersContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _diagnostic rule metadata_. **/
export type TaskReportDiagnosticScope = "directory" | "file-placement" | "unclassified";
export type RuleScopeCategory = "file" | "folder" | "project";

export type DiagnosticRuleData = {
	readonly message: string;
	readonly hint: string;
	readonly scope_category: RuleScopeCategory;
	readonly task_report_scope: TaskReportDiagnosticScope;
};

/** Responsibilities: _reference query classification_. **/
export enum TypeScriptReferenceQueryKind {
	CallOwner = "call-owner",
	PropertyOwner = "property-owner",
	CallOrPropertyOwner = "call-or-property-owner",
	MethodReference = "method-reference",
}

export type TypeScriptMetadataSourceLocation = { readonly line: number };

/** Responsibilities: _source declaration registration input_. **/
export type SourceFileDeclarationRegistration = {
	readonly source: ts.SourceFile;
	readonly declarations: SourceFileDeclarationMap;
};

export enum TypeScriptReferenceOwnerQueryKind {
	CallOwner = "call-owner",
	PropertyOwner = "property-owner",
	CallOrPropertyOwner = "call-or-property-owner",
}

export type TypeScriptClassFieldContext = {
	file: string;
	relative_file: string;
	source_file: ts.SourceFile;
	imports: Map<string, ImportedFunction>;
	functions: StringSetMap;
};

export type FieldAssignment = { field: string; name: string };

export type DestructuredInstanceOptions = {
	node: ts.VariableDeclaration;
	initializer: ts.Expression;
	current_owner: string;
	source_file: ts.SourceFile;
	property_state: TypeScriptPropertyStateContract;
};

/** Responsibilities: _static expression binding scope names_. **/
export type TypeScriptStaticExpressionBindingNames = ReadonlySet<string>;
export type TypeScriptStaticExpressionBindingNameCache = WeakMap<ts.Node, TypeScriptStaticExpressionBindingNames>;
export type TypeScriptStaticExpressionBindingNameTraversal = {
	readonly names: Set<string>;
	readonly node: ts.Node;
	readonly root: ts.Node;
};

/** Responsibilities: _callable metric components_. **/
export type CallableMetricComponents = {
	lines: number;
	sloc: number;
	characters: number;
	control_flow_depth: number;
	argument_uses: ArgumentUse[];
	typed_arguments: TypedArgument[];
};

/** Responsibilities: _metadata node flag mapping_. **/
export type TypeScriptMetadataNodeFlagGroup = {
	readonly node_kinds: readonly ts.SyntaxKind[];
	readonly flags: number;
};

/** Responsibilities: _metadata node index configuration_. **/
export type TypeScriptMetadataNodeIndexConfiguration = {
	readonly flags_by_kind: ReadonlyMap<ts.SyntaxKind, number>;
	readonly node_kinds: readonly ts.SyntaxKind[];
};


/** Responsibilities: _AST source traversal_, _project source access_. **/
export type TypeScriptAstSourceOptions = {
	source_file: ts.SourceFile;
	traversal: TypeScriptAstTraversalContract;
	project_root: string;
	path_adapter: NodePathAdapterProtocol;
	stage_timer: LintStageTimerContract;
	source_io: ProjectSourceIOContract;
	source_resolver: SourceFileResolverContract;
};

/** Responsibilities: _AST node dispatch dependencies_. **/
export type TypeScriptAstNodeDispatchOptions = {
	node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
	ownership_node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
};

/** Responsibilities: _AST declaration binding dependencies_. **/
export type TypeScriptAstDeclarationOptions = {
	declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	declaration_predicates: DeclarationPredicatesContract;
	declaration_names: TypeScriptInstanceBindingNamesContract;
	instance_bindings: TypeScriptInstanceBindingsContract;
};

/** Responsibilities: _AST expression alias dependencies_. **/
export type TypeScriptAstAliasOptions = {
	stored_bind_aliases: TypeScriptStoredBindAliasContract;
	static_expression_values: StaticExpressionValuesContract;
	expression_names: ExpressionNamesContract;
	expression_aliases: TypeScriptExpressionAliasesContract;
	require_aliases: TypeScriptExpressionAliasesContract;
	call_return_analysis: TypeScriptCallReturnAnalysisContract;
};

/** Responsibilities: _AST analysis services_. **/
export type TypeScriptAstAnalysisServicesOptions = {
	statement_sloc: TypeScriptStatementSlocContract;
	registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	syntax: SyntaxContract;
};

export type TypeScriptAstReferenceSettingsOptions = {
	stage_name_prefix: string;
	resolve_imports: boolean;
};

/** Responsibilities: _AST option groups_, _reference settings_. **/
export type TypeScriptAstOptions = {
	source: TypeScriptAstSourceOptions;
	ast_adapters: TypeScriptAstAdapterDependencies;
	traversal_adapter: TypeScriptAstTraversalAdapterProtocol;
	dispatch: TypeScriptAstNodeDispatchOptions;
	declarations: TypeScriptAstDeclarationOptions;
	aliases: TypeScriptAstAliasOptions;
	analysis_services: TypeScriptAstAnalysisServicesOptions;
	reference_settings: TypeScriptAstReferenceSettingsOptions;
};

/** Responsibilities: _stored alias member expression_. **/
export type StoredAliasMemberExpression = {
	readonly expression: ts.Expression;
};

/** Responsibilities: _stored alias declaration AST dependencies_. **/
export type TypeScriptStoredAliasDeclarationAdapters = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _stored bind alias AST dependencies_. **/
export type TypeScriptStoredBindAliasAdapters = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
};

/** Responsibilities: _AST options factory behavior_. **/
export interface TypeScriptAstOptionsFactoryContract {
	options(file: string, text: string): TypeScriptAstOptions;
	timed_options(file: string, text: string, stage_timer: LintStageTimerContract): TypeScriptAstOptions;
}

export type TypeScriptMetadataSpans = {
	module_constant_spans: AstSourceSpan[];
	module_type_spans: AstSourceSpan[];
	module_protocol_spans: AstSourceSpan[];
};
export type TypeScriptAstDeclarationMetadataOptions = {
	source_file: ts.SourceFile;
	stage_timer: LintStageTimerContract;
};
export type TypeScriptClassMemberMetrics = {
	lines: number;
	sloc: number;
};
export type TypeScriptClassHeritage = {
	interfaces: string[];
	base_class_names: string[];
};
/** Responsibilities: _class node structure_. **/
export type TypeScriptClassNodeStructure = {
	readonly interfaces: string[];
	readonly base_class_names: readonly string[];
	readonly methods: AstCallableNode[];
	readonly fields: AstClassField[];
	readonly dependencies: string[];
};
/** Responsibilities: _class analysis state_. **/
export type TypeScriptClassNodeAnalysis = {
	readonly extends_external_class: boolean;
	readonly is_data_class: boolean;
	readonly type_contract: boolean;
	readonly protocol: boolean;
	readonly callback_fields: number;
	readonly inline_callback_fields: number;
	readonly untyped_fields: NamedLine[];
};
/** Responsibilities: _class node features_. **/
export type TypeScriptClassNodeFeatures = {
	readonly structure: TypeScriptClassNodeStructure;
	readonly analysis: TypeScriptClassNodeAnalysis;
};
export type TypeScriptClassAstSections = {
	structure: AstClassNodeStructure;
	classification: AstClassNodeClassification;
	field_analysis: AstClassNodeFieldAnalysis;
};
export type TreeMetadataState = {
	import_issues: AstImportIssue[];
	type_declarations: NamedLine[];
	named_symbols: NamedSymbol[];
	symbol_references: NamedLine[];
	attribute_accesses: LineDepth[];
};

export type TypeScriptMetadataCollectionOptions = {
	state: TreeMetadataState;
	literal_references: AstLiteralReference[];
	literal_constants: AstLiteralConstant[];
	line_for: CallableSourceLineResolver;
};
export type TypeScriptDerivedMetadata = {
	parse_issues: AstParseIssue[];
	call_references: AstCallableReference[];
	responsibility_targets: AstResponsibilityTarget[];
	reference_aliases: AstReferenceAlias[];
	type_members: AstTypeMembers;
};
export type TypeScriptNormalizedFileParts = {
	readonly classes: AstClassNode[];
	readonly functions: AstCallableNode[];
	readonly tree: TypeScriptTreeMetadata;
	readonly derived: TypeScriptDerivedMetadata;
	readonly spans: TypeScriptMetadataSpans;
};
/** Responsibilities: _kind TypeScript traversal representation_. **/
export const RESPONSIBILITY_CONTAINER_KIND = {
	Class: MODULE_CLASS_KIND,
	Interface: MODULE_INTERFACE_KIND,
	Root: MODULE_ROOT_KIND,
} as const;
export type ResponsibilityContainerKind = "class" | "interface" | "root";
export type ResponsibilityContainer = { kind: ResponsibilityContainerKind; line: number };
export type SourceLineRange = { start: number; end: number };
export type CallableDataOptions = {
	name: string;
	node: ts.SignatureDeclarationBase;
	visibility: AstVisibility;
	owner: string;
};
export type ClassCallableNodeOptions = {
	member: ts.ClassElement;
	callable: ts.FunctionLikeDeclaration;
	name: string;
	owner: string;
};
export type TypeScriptClassDeclarationMetadataOptions = {
	class_declaration: ts.ClassLikeDeclaration;
	fallback_name: string;
	source_file: ts.SourceFile;
	callable_nodes: TypeScriptClassCallableNodesContract;
	member_data: TypeScriptClassMembersContract;
	field_data: TypeScriptClassFieldMetadataContract;
};
export type ArgumentUse = { name: string; count: number };
export type TypedArgument = { name: string; type: string; kind: AstTypeKind };
export type CallableTypeData = { parameter_types: string[]; return_type: string };
export type CallableNodeMetrics = {
	lines: number;
	sloc: number;
	characters: number;
	control_flow_depth: number;
	argument_uses: ArgumentUse[];
	typed_arguments: TypedArgument[];
	argument_count: number;
	parameter_types: string[];
	return_type: string;
};
export type DestructuredAlias = { name: string; owner: string };
export type TypeScriptInstanceLookup = { readonly bound: boolean; readonly value: string };
export type TypeScriptReferenceShape = {
	readonly name: string;
	readonly arguments: readonly ts.TypeNode[];
};
export type TypeScriptTypeDetails = {
	readonly union: boolean;
	readonly union_types: readonly ts.TypeNode[];
	readonly parenthesized_type: readonly ts.TypeNode[];
	readonly is_function: boolean;
	readonly reference_name: string;
	readonly reference_arguments: readonly ts.TypeNode[];
};
