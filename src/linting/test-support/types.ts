import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { ExternalImportedTypesContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TestTargetImportResolverContract } from "src/testing_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
	TypeScriptSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type {
	TypeScriptCallableAliasesContract,
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectCallableAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _instance alias binding request_. **/
export type TypeScriptInstanceAliasQuery = {
	readonly target: ts.Identifier;
	readonly expression: ts.NewExpression;
};

/** Responsibilities: _identifier alias binding request_. **/
export type TypeScriptIdentifierAliasQuery = {
	readonly target: ts.Identifier;
	readonly source: ts.Identifier;
};

/** Responsibilities: _object alias binding request_. **/
export type TypeScriptObjectAliasQuery = {
	readonly target: ts.Identifier;
	readonly initializer: ts.Expression;
};

/** Responsibilities: _test-file violation collector initialization_. **/
export type TestFileViolationCollectorOptions = {
	readonly import_resolver: TestTargetImportResolverContract;
	readonly source_paths: readonly string[];
	readonly project_root: string;
	readonly source_io: ProjectSourceIOContract;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly ast_adapters: TestTargetsAstAdapters;
};

/** Responsibilities: _test import usage index_. **/
export interface TestTargetImportUsageIndexContract {
	prepare_typescript(statements: readonly ts.Statement[]): void;
	prepare_python(source_text: string): void;
	count(name: string): number;
}

export type TestTargetImportAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _test target validation AST dependencies_. **/
export type TestTargetsAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly source_files: TypeScriptSourceFileAdapterProtocol;
};

/** Responsibilities: _external imported type AST dependencies_. **/
export type ExternalImportedTypesAstAdapters = {
	readonly expressions: ExternalImportedTypesExpressionAdapters;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _external imported type expression adapters_. **/
export type ExternalImportedTypesExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly literals: TypeScriptAstExpressionLiteralAdapterProtocol;
};

/** Responsibilities: _fake object AST dependencies_. **/
export type FakeObjectAstAdapters = {
	readonly compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly declarations: TypeScriptCallableDeclarationAdapters;
	readonly expressions: TypeScriptExpressionShapeAdapters;
	readonly expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	readonly control_statements: TypeScriptAstControlStatementAdapterProtocol;
};

/** Responsibilities: _callable declaration adapters_. **/
export type TypeScriptCallableDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
};

export type CallableNodeReferenceClassifier = (node: ts.Node) => boolean;

export type CallableReturnCandidateMatcher = (candidate: ts.Node) => boolean;

export type CallableBodyAnalyzer = (body: ts.ConciseBody, callable: ts.FunctionLikeDeclaration) => boolean;

/** Responsibilities: _return expression traversal step_. **/
export enum FakeObjectReturnExpressionStepState {
	Advance = "advance",
	Complete = "complete",
	Invalid = "invalid",
	NotApplicable = "not-applicable",
}

export type FakeObjectReturnExpressionStep = {
	readonly parent: ts.Node;
	readonly state: FakeObjectReturnExpressionStepState;
};

/** Responsibilities: _expression shape adapters_. **/
export type TypeScriptExpressionShapeAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

/** Responsibilities: _fake object classifier dependencies_. **/
export type FakeObjectOptions = {
	readonly external_contract_types: ExternalImportedTypesContract;
	readonly callable_aliases: TypeScriptCallableAliasesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly object_aliases: TypeScriptObjectCallableAliasesContract;
	readonly module_contract_object: ModuleLevelObjectContract;
	readonly ast_adapters: FakeObjectAstAdapters;
};

/** Responsibilities: _module contract object classification_. **/
export interface ModuleLevelObjectContract {
	shared_contract(parent: ts.Node, object: ts.ObjectLiteralExpression): boolean;
}

/** Responsibilities: _module-level object AST dependencies_. **/
export type ModuleLevelObjectAstAdapters = {
	readonly declarations: ModuleLevelObjectDeclarationAdapters;
	readonly expressions: TypeScriptExpressionShapeAdapters;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _module-level object declaration adapters_. **/
export type ModuleLevelObjectDeclarationAdapters = {
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
};

/** Responsibilities: _callable alias AST dependencies_. **/
export type TypeScriptObjectCallableScopeAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _callable alias AST dependencies_. **/
export type TypeScriptCallableAliasAstAdapters = {
	readonly declarations: TypeScriptCallableDeclarationAdapters;
	readonly expressions: TypeScriptExpressionShapeAdapters;
};

/** Responsibilities: _callable type binding AST dependencies_. **/
export type TypeScriptCallableTypeBindingAstAdapters = {
	readonly declarations: TypeScriptCallableTypeDeclarationAdapters;
};

/** Responsibilities: _callable type declaration adapters_. **/
export type TypeScriptCallableTypeDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
};
