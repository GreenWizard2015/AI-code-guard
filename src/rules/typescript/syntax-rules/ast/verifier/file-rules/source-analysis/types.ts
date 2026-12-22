import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import type { RuleContextContract } from "src/linting/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { CodeCategoryIndexContract } from "src/rules/support/protocols";
import type { ProjectRuleResultCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type {
	CallbackValueStateContract,
	TestCallbackPropertyQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { AstClassNode, NormalizedAstFile } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _file rule dispatch request_. **/
export type TypeScriptFileRuleDispatchRequest = {
	readonly verification: TypeScriptNodeVerificationRequest;
};

/** Responsibilities: _file AST rule dependencies_. **/
export type TypeScriptFileAstRulesOptions = {
	readonly project_rule_cache: ProjectRuleResultCacheContract;
	readonly source_map_cache: SourceFileMapResolverCacheContract;
	readonly text_rules: TypeScriptFileTextRulesContract;
	readonly declaration_rules: TypeScriptFileDeclarationRulesContract;
	readonly semantic_rules: TypeScriptFileSemanticRulesContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _test integration usage dependencies_. **/
export type TypeScriptTestIntegrationUsageOptions = {
	readonly source_file: ts.SourceFile;
	readonly path_syntax: TestIntegrationPathSyntaxContract;
	readonly source_path: string;
	readonly project_sources: ReadonlyMap<string, ts.SourceFile>;
	readonly callbacks: TestAndHookCallbacks;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _source text rule operations_. **/
export interface TypeScriptFileTextRulesContract {
	append(request: TypeScriptNodeVerificationRequest): void;
}

/** Responsibilities: _source declaration rule operations_. **/
export interface TypeScriptFileDeclarationRulesContract {
	append_class_filename(request: TypeScriptNodeVerificationRequest): void;
	append_module_declarations(request: TypeScriptModuleDeclarationRequest): void;
}

/** Responsibilities: _module declaration placement input_. **/
export type TypeScriptModuleDeclarationRequest = {
	readonly file: string;
	readonly normalized_ast: NormalizedAstFile;
	readonly context: RuleContextContract;
};

/** Responsibilities: _source semantic rule operations_. **/
export interface TypeScriptFileSemanticRulesContract {
	append(request: TypeScriptNodeVerificationRequest): void;
}

/** Responsibilities: _source class-name collection_. **/
export interface TypeScriptSemanticClassNamesContract {
	class_names(class_declarations: readonly AstClassNode[]): ReadonlySet<string>;
}

export type TypeScriptStringAliasResolution = {
	readonly found: boolean;
	readonly value: string;
};

export type TypeScriptTestIntegrationUse = {
	readonly line: number;
	readonly has_integration_import: boolean;
};

/** Responsibilities: _test integration imports_, _test usage cases_. **/
export interface TestIntegrationUsageContract {
	file_imported(): boolean;
	cases(): TypeScriptTestIntegrationUse[];
}

export type TypeScriptIntegrationContext = {
	readonly sources: TypeScriptIntegrationSourceIndex;
	readonly path_syntax: TestIntegrationPathSyntaxContract;
};

export type IntegrationPlacementRequest = {
	readonly verification: TypeScriptNodeVerificationRequest;
	readonly file: string;
	readonly inside_tree: boolean;
	readonly misplaced_path: boolean;
	readonly usage: TestIntegrationUsageContract;
};

export type TypeScriptIntegrationSourceIndex = ReadonlyMap<string, ts.SourceFile>;

/** Responsibilities: _TypeScript file text services_. **/
export interface TypeScriptFileTextScopeContract {
	categories(): CodeCategoryIndexContract;
	integration_context(): TypeScriptIntegrationContext;
}

export type TestCallback = {
	call: ts.CallExpression;
	callback: ts.FunctionLikeDeclaration;
	suites: readonly ts.CallExpression[];
};

export type TestCallbackResolution = "callback" | "shadowed" | "missing";

export type TestCallbackResolutionRequest = {
	readonly expression: ts.Expression;
	readonly location: ts.Node;
	readonly visited: Set<string>;
	readonly callbacks: ts.FunctionLikeDeclaration[];
};

export type CallableTestCallbackVisitor = (callback: ts.FunctionLikeDeclaration) => void;

export type TestCallbackBindingRequest = {
	readonly name: string;
	readonly location: ts.Node;
	readonly visited: Set<string>;
	readonly callbacks: ts.FunctionLikeDeclaration[];
};

export type TestCallbackDeclarationRequest = {
	readonly name: string;
	readonly location: ts.Node;
	readonly declaration: ts.VariableDeclaration;
	readonly visited: Set<string>;
	readonly callbacks: ts.FunctionLikeDeclaration[];
};

export type CallableVariableStatementVisit = (statement: ts.VariableStatement) => void;

export type HookCallback = { callback: ts.FunctionLikeDeclaration; suites: readonly ts.CallExpression[] };
export type HelperCallback = {
	readonly kind: string;
	readonly name: string;
	readonly owner_name: string;
	readonly property_name: string;
	readonly callback: ts.FunctionLikeDeclaration;
};
export type ObjectHelperRequest = { readonly owner_name: string; readonly object: ts.ObjectLiteralExpression };
export type ObjectHelperProperty = {
	readonly property: ts.ObjectLiteralElementLike;
	readonly owner_name: string;
	readonly property_name: string;
};
export type ObjectMethodHelper = {
	readonly method: ts.MethodDeclaration;
	readonly owner_name: string;
	readonly property_name: string;
};
export type ObjectValueHelper = {
	readonly assignment: ts.PropertyAssignment;
	readonly owner_name: string;
	readonly property_name: string;
};
export type HelperReference = { readonly node: ts.Node; readonly owner_name: string; readonly property_name: string };
type CallbackObjectLookupDeclarationRequest = {
	readonly declaration: ts.VariableDeclaration;
	readonly owner: string;
	readonly use_site: ts.Node;
	readonly known_aliases: ReadonlySet<string>;
	readonly visitor: CallableCallbackObjectVisitor;
};
type CallableCallbackObjectVisitor = (object: ts.ObjectLiteralExpression) => void;
type CallableCallbackObjectDeclarationResolver = (request: CallbackObjectLookupDeclarationRequest) => boolean;
export type CallableTestCallbackExpressionResolver = (request: TestCallbackResolutionRequest) => TestCallbackResolution;
/** Responsibilities: _callback object scope lookup_. **/
export interface TestCallbackObjectScopeLookupContract {
	callback_object(
		requested_owner: string,
		object_site: ts.Node,
		known_aliases: ReadonlySet<string>,
		object_visitor: CallableCallbackObjectVisitor,
		resolve_declaration: CallableCallbackObjectDeclarationResolver,
	): boolean;
}
/** Responsibilities: _callback assignment collection_, _latest callback value lookup_. **/
export type CallableTestCallbackStringAliasValue = (expression: ts.Expression, expression_site: ts.Node) => string;
export type CallableTestCallbackObjectValue = (
	owner: string,
	use_site: ts.Node,
) => CallbackValueStateContract<ts.ObjectLiteralExpression>;
export type TestCallbackPropertyDependencies = {
	readonly object_value: CallableTestCallbackObjectValue;
	readonly resolve_key: CallableTestCallbackStringAliasValue;
};
export type CallbackPropertyResolutionRequest = {
	readonly query: TestCallbackPropertyQuery;
	readonly use_site: ts.Node;
};
export type CallableHelperStringAliasValue = (expression: ts.Expression, expression_site: ts.Node) => string;
export type HelperTraversal = { readonly node: ts.Node; readonly helpers: HelperCallback[] };
export type HelperUsage = { readonly scope: ts.Node; readonly helper: HelperCallback };
export type TestAndHookCallbacks = { tests: TestCallback[]; hooks: HookCallback[] };
export type IntegrationImportBindings = { names: Map<string, string> };
export type IntegrationImportClauseRequest = { readonly clause: ts.ImportClause; readonly specifier: string };
export type IntegrationNamedBindingsRequest = { readonly bindings: ts.NamedImportBindings; readonly specifier: string };
export type IntegrationBindingNamesRequest = { readonly name: ts.BindingName; readonly specifier: string };
export type ImportedHelperSource = { readonly path: string; readonly source: ts.SourceFile };
/** Responsibilities: _missing process result handling_. **/
export type CallableProcessAnalysisResultMissing<Result> = () => Result;

/** Responsibilities: _found process result handling_. **/
export type CallableProcessAnalysisResultFound<Value, Result> = (value: Value) => Result;

/** Responsibilities: _process result flattening callback_. **/
export type CallableProcessAnalysisResultFlatMap<Value, Next> = (value: Value) => ProcessAnalysisResultContract<Next>;

/** Responsibilities: _process result state access_, _process result composition_. **/
export interface ProcessAnalysisResultContract<Value> {
	visit<Result>(
		missing: CallableProcessAnalysisResultMissing<Result>,
		found: CallableProcessAnalysisResultFound<Value, Result>,
	): Result;
	map<Next>(transform: CallableProcessAnalysisResultFound<Value, Next>): ProcessAnalysisResultContract<Next>;
	flat_map<Next>(transform: CallableProcessAnalysisResultFlatMap<Value, Next>): ProcessAnalysisResultContract<Next>;
}

/** Responsibilities: _process value analysis boundary_. **/
export interface ProcessValueAnalysisHostContract {
	variable_initializer(
		name: string,
		location: ts.Node,
		visited: ReadonlySet<string>,
	): ProcessAnalysisResultContract<ts.Expression>;
	import_binding_names(clause: ts.ImportClause): ReadonlySet<string>;
	object_property(
		expression: ts.Expression,
		property_name: string,
		location: ts.Node,
		visited: ReadonlySet<string>,
	): ProcessAnalysisResultContract<ts.Expression>;
}
export type CallableProcessPropertyKeyResolver = (
	expression: ts.Expression,
	location: ts.Node,
) => ProcessAnalysisResultContract<string>;
export type TestFrameworkNames = {
	readonly test: ReadonlySet<string>;
	readonly suite: ReadonlySet<string>;
	readonly hook: ReadonlySet<string>;
};
export type TestCallbackCollectionRequest = {
	readonly node: ts.Node;
	readonly suites: readonly ts.CallExpression[];
	readonly names: TestFrameworkNames;
	readonly callbacks: TestAndHookCallbacks;
};
export type TestCallCallbackRequest = {
	readonly call: ts.CallExpression;
	readonly suites: readonly ts.CallExpression[];
	readonly names: TestFrameworkNames;
	readonly callbacks: TestAndHookCallbacks;
};
export type HelperScopeCollectionRequest = {
	readonly scope: ts.Node;
	readonly helpers: readonly HelperCallback[];
	readonly visited: Set<ts.Node>;
	readonly scopes: ts.Node[];
};
export type TestIntegrationContext = {
	readonly bindings: IntegrationImportBindings;
	readonly module_imports: readonly string[];
	readonly module_call_use: boolean;
};
