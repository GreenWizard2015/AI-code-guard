import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { JestSuiteCollectorContract } from "src/testing_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest test callback identity_. **/
export type TestCallbackContext = {
	readonly callback: ts.FunctionLikeDeclaration;
};

/** Responsibilities: _TestFixture callback classification inputs_. **/
export type TestFixtureCallbackUsageOptions = {
	readonly source_file: ts.SourceFile;
	readonly fixture_imports: ReadonlySet<string>;
	readonly context: TestCallbackContext;
	readonly ast_adapters: JestProductionBehaviorAstAdapters;
};

/** Responsibilities: _Jest production usage AST adapter dependencies_. **/
export type JestProductionUsageAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _Jest production import AST adapter dependencies_. **/
export type JestProductionImportAstAdapters = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
};

/** Responsibilities: _Jest production behavior AST adapter dependencies_. **/
export type JestProductionBehaviorAstAdapters = {
	readonly declarations: TypeScriptAstDeclarationAdapterDependencies;
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly traversal: TypeScriptAstTraversalAdapterProtocol;
};

/** Responsibilities: _TestFixture callback classification_. **/
export interface TestFixtureCallbackUsageContract {
	fixture_request(request: ts.CallExpression): boolean;
	request_callback(callback_function: ts.FunctionLikeDeclaration): boolean;
	lint_call(expression: ts.CallExpression): boolean;
}

/** Responsibilities: _resolved module path_, _module import clause_. **/
export type ResolvedModuleImport = {
	readonly module_path: string;
	readonly clause: ts.ImportClause;
};

/** Responsibilities: _production call resolution_. **/
export interface ProductionImportIndexContract {
	collect(): ReadonlySet<string>;
	fixture_import_names(): ReadonlySet<string>;
	imported_receiver(expression: ts.Expression): boolean;
	namespace_receiver(expression: ts.Expression): boolean;
}

/** Responsibilities: _production import index construction_. **/
export type ProductionImportIndexOptions = {
	test_path_syntax: TestPathSyntaxContract;
	source_file: ts.SourceFile;
	resolver: TypeScriptModuleResolverContract;
};

/** Responsibilities: _Jest production usage analysis inputs_. **/
export type JestTestProductionUsageOptions = {
	readonly suite_collector: JestSuiteCollectorContract;
	readonly test_path_syntax: TestPathSyntaxContract;
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly resolver: TypeScriptModuleResolverContract;
};

/** Responsibilities: _Jest production usage analysis_. **/
export interface JestTestProductionUsageContract {
	production_imports(): ProductionImportIndexContract;
	violations(imports: ProductionImportIndexContract, tests: readonly ts.CallExpression[]): ViolationContract[];
}
