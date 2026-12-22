import type { JestExpressionIdentityContract } from "src/model/protocols";
import type { TypeScriptStatementSlocContract } from "src/model/protocols";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type {
	JestBindingIndexContract,
	JestInlineAssertionObjectLiteralsContract,
	JestMatcherAccessContract,
	JestSuiteCollectorContract,
	JestTestSizeContract,
} from "src/testing_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstStatementAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstIdentifierFactoryAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { JestSuite } from "src/types";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

export type JestRulePair = {
	first: DiagnosticRuleContract;
	second: DiagnosticRuleContract;
};

export type JestNamespaceNames = ReadonlySet<string>;
export type JestNamespaceNameIndex = WeakMap<ts.SourceFile, JestNamespaceNames>;

/** Responsibilities: _Jest callback collection_, _test callback membership_. **/
export interface JestTestCallbackIndexContract {
	collect(): void;
	contains(node: ts.Node): boolean;
}

/** Responsibilities: _Jest hidden operation recognition_. **/
export interface JestHiddenOperationRecognizerContract {
	recognizes_hidden_operation(expression: ts.Expression): boolean;
}

export type JestLocalOperationAliasIndexOptions = {
	readonly source_file: ts.SourceFile;
	readonly operation_names: Set<string>;
	readonly aliases: Set<string>;
	readonly namespaces: Set<string>;
	readonly test_names: Set<string>;
	readonly suite_names: Set<string>;
	readonly recognizer: JestHiddenOperationRecognizerContract;
};

export type JestImportedAliasRegistration = {
	readonly imported_name: string;
	readonly local_name: string;
	readonly namespace_import: boolean;
};

export type JestLocalAliasBinding = {
	readonly local_name: string;
	readonly source_name: string;
};

export type JestLocalAliasInitialization = {
	readonly local_name: string;
	readonly initializer: ts.Expression;
};

export type JestSetupRulesOptions = {
	readonly suite_collector: JestSuiteCollectorContract;
	readonly test_size: JestTestSizeContract;
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly expression_identity: JestExpressionIdentityContract;
	readonly ast_adapters: JestSetupRulesAstAdapters;
};

export type JestSetupRulesAstAdapters = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

export type JestLocalOperationAliasAstAdapters = {
	readonly declarations: JestLocalOperationAliasDeclarationAdapters;
	readonly expressions: JestExpressionShapeLiteralAdapters;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
	readonly identifier_factory: TypeScriptAstIdentifierFactoryAdapterProtocol;
};

export type JestFrameworkApiMatcherAdapters = {
	readonly expressions: JestExpressionShapeLiteralAdapters;
};

export type JestTestCallbackIndexAdapters = {
	readonly expressions: JestTestCallbackExpressionAdapters;
	readonly declarations: JestTestCallbackDeclarationAdapters;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

export type JestLocalOperationAliasDeclarationAdapters = {
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
};

export type JestExpressionShapeLiteralAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly literals: TypeScriptAstExpressionLiteralAdapterProtocol;
};

export type JestTestCallbackExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
};

export type JestTestCallbackDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
};

/** Responsibilities: _Jest test shape AST adapter dependencies_. **/
export type JestTestShapeAstAdapters = {
	readonly compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly statements: TypeScriptAstStatementAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Jest test shape violation dependencies_. **/
export type JestTestShapeViolationsOptions = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly tests: ts.CallExpression[];
	readonly expect_aliases: TypeScriptExpressionAliasesContract;
	readonly matcher_access: JestMatcherAccessContract;
	readonly ast_adapters: JestTestShapeAstAdapters;
};

/** Responsibilities: _Jest framework API matching_. **/
export interface JestFrameworkApiMatcherContract {
	matches_framework_api(expression: ts.Expression, api_names: ReadonlySet<string>): boolean;
}

/** Responsibilities: _Jest suite policy location and suites_. **/
export type JestTestSuitePolicyContext = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly suites: JestSuite[];
};

/** Responsibilities: _Jest suite policy collaborator dependencies_. **/
export type JestTestSuitePolicyCollaborators = {
	readonly suite_collector: JestSuiteCollectorContract;
	readonly inline_objects: JestInlineAssertionObjectLiteralsContract;
	readonly bindings: JestBindingIndexContract;
};

/** Responsibilities: _Jest suite policy analysis dependencies_. **/
export type JestTestSuitePolicyAnalysis = {
	readonly expect_aliases: TypeScriptExpressionAliasesContract;
	readonly stage_timer: LintStageTimerContract;
	readonly statement_sloc: TypeScriptStatementSlocContract;
	readonly expression_identity: JestExpressionIdentityContract;
	readonly ast_adapters: JestTestShapeAstAdapters;
};

/** Responsibilities: _Jest suite policy options_. **/
export type JestTestSuitePolicyOptions = {
	readonly context: JestTestSuitePolicyContext;
	readonly collaborators: JestTestSuitePolicyCollaborators;
	readonly analysis: JestTestSuitePolicyAnalysis;
};
