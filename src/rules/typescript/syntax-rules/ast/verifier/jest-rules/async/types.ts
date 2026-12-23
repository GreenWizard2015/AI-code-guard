import type { JestBindingIndexContract, JestSuiteCollectorContract } from "src/testing_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest asynchronous declaration adapters_. **/
export type JestAsyncDeclarationAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
};

/** Responsibilities: _Jest asynchronous expression adapters_. **/
export type JestAsyncExpressionAdapters = {
	readonly shape: TypeScriptAstExpressionShapeAdapterProtocol;
	readonly wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
};

/** Responsibilities: _Jest asynchronous statement adapters_. **/
export type JestAsyncStatementAdapters = {
	readonly control: TypeScriptAstControlStatementAdapterProtocol;
	readonly loops: TypeScriptAstLoopStatementAdapterProtocol;
};

/** Responsibilities: _Jest asynchronous analysis adapters_. **/
export type JestAsyncAdapters = {
	readonly declarations: JestAsyncDeclarationAdapters;
	readonly expressions: JestAsyncExpressionAdapters;
	readonly statements: JestAsyncStatementAdapters;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Jest execution dependency inputs_. **/
export type JestExecutionDependencyOptions = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly suite_collector: JestSuiteCollectorContract;
	readonly suite_tests: readonly ts.CallExpression[];
	readonly bindings: JestBindingIndexContract;
	readonly ast: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _asynchronous Jest callback analysis context_. **/
export type JestAsyncCallbackContext = {
	readonly callback: ts.FunctionLikeDeclaration;
	readonly bindings: JestBindingIndexContract;
};
