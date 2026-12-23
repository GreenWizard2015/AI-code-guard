import type { ReadonlyStringSet, StringSet, StringSetMap, StringStringMap } from "src/analysis_types";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectAnalysisIdentityContract } from "src/runtime_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	AstLiteralConstant,
	AstLiteralReference,
	AstReferenceAlias,
	AstResponsibilityTarget,
	AstSourceSpan,
	AstTypeMembersSerialized,
	FunctionCount,
	LineDepth,
	NamedLine,
	NamedSymbol,
	NormalizedAstControlFlow,
	NormalizedAstSource,
} from "src/types";
import type { AstCallableReference } from "src/types";
import type ts from "typescript";

/** Responsibilities: _cache AST references contract_. **/
export type AstCacheAstReferences = {
	readonly attribute_accesses: LineDepth[];
	readonly named_symbols: NamedSymbol[];
	readonly type_declarations: NamedLine[];
	readonly symbol_references: NamedLine[];
	readonly literal_references: AstLiteralReference[];
	readonly literal_constants: AstLiteralConstant[];
	readonly reference_aliases: AstReferenceAlias[];
	readonly call_references: AstCallableReference[];
	readonly type_members: AstTypeMembersSerialized;
};
/** Responsibilities: _cache module metadata contract_. **/
export type AstCacheAstModuleMetadata = {
	readonly module_constant_spans: AstSourceSpan[];
	readonly module_type_spans: AstSourceSpan[];
	readonly module_protocol_spans: AstSourceSpan[];
	readonly responsibility_targets: AstResponsibilityTarget[];
	readonly python_exports: string[];
	readonly python_callable_count: FunctionCount;
	readonly python_main_guard: boolean;
	readonly docstring_spans: AstSourceSpan[];
};
/** Responsibilities: _AST cache record_. **/
export type AstCacheAst = {
	readonly source: NormalizedAstSource;
	readonly references: AstCacheAstReferences;
	readonly control_flow: NormalizedAstControlFlow;
	readonly module_declarations: AstCacheAstModuleMetadata;
};

export type StringSetToStringMapCache = WeakMap<StringSet, StringStringMap>;

export type NodeStringSetMapCache = WeakMap<ts.Node, StringSetMap>;

export type NodeReadonlyStringSetCache = WeakMap<ts.Node, ReadonlyStringSet>;

/** Responsibilities: _global analysis project inputs_. **/
export type GlobalAnalysisCacheProjectOptions = {
	readonly repo_root: string;
	readonly files: ReadonlySet<string>;
	readonly ignored_files: ReadonlySet<string>;
	readonly entry_files: readonly string[];
	readonly identity: ProjectAnalysisIdentityContract;
	readonly context_identity: string;
};

/** Responsibilities: _global analysis cache dependencies_. **/
export type GlobalAnalysisCacheDependencyOptions = {
	readonly file_io: IOContract;
	readonly source_io: ProjectSourceIOContract;
	readonly temporary_write_paths: Set<string>;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	readonly typescript: TypeScriptModuleAdapterDependencies;
};

/** Responsibilities: _global analysis cache configuration_. **/
export type GlobalAnalysisCacheOptions = {
	readonly project: GlobalAnalysisCacheProjectOptions;
	readonly dependencies: GlobalAnalysisCacheDependencyOptions;
};

export type FileAnalysisCacheOptions = {
	repo_root: string;
	analysis_identity: ProjectAnalysisIdentityContract;
	context_identity: string;
	file_io: IOContract;
	source_io: ProjectSourceIOContract;
	typescript: TypeScriptModuleAdapterDependencies;
};
