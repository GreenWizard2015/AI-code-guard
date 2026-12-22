import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { TypeScriptRuleScopeContract } from "src/linting/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { RuleContract } from "src/reporting_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { AstPropertySourceIndexContract } from "src/source_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptPropertyModuleResolverContract } from "src/type_script_module_protocols";
import type { NormalizedAstFile } from "src/types";
import type {
	TypeScriptCallExpressionInspectorContract,
	TypeScriptNodeRuntimeRulesData,
} from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _source token classification_. **/
export type TypeScriptSourceTokenKind = "comment" | "string" | "other";

/** Responsibilities: _source import analysis_. **/
export type TypeScriptSemanticImportSource = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
};

/** Responsibilities: _source semantic analysis_. **/
export type TypeScriptSemanticSource = {
	readonly file: string;
	readonly source_file: ts.SourceFile;
	readonly normalized_ast: NormalizedAstFile;
};

/** Responsibilities: _source semantic analysis context_. **/
export type TypeScriptSemanticSourceContext = {
	readonly source: TypeScriptSemanticSource;
	readonly rule_scope: TypeScriptRuleScopeContract;
};

/** Responsibilities: _syntax verifier initialization_. **/
export type TypeScriptSyntaxNodeVerifierOptions = {
	readonly runtime_rules: TypeScriptNodeRuntimeRulesData;
	readonly type_guard_rule: RuleContract;
	readonly bind_rule: RuleContract;
	readonly call_expression_inspector: TypeScriptCallExpressionInspectorContract;
	readonly expression_names: ExpressionNamesContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _AST property source graph adapters_. **/
export type AstPropertySourceGraphAdapters = {
	readonly expressions: TypeScriptAstExpressionAdapterDependencies;
	readonly module_bindings: ModuleBindingAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
};

/** Responsibilities: _AST property source graph construction inputs_. **/
export type AstPropertySourceGraphOptions = {
	readonly root_source: ts.SourceFile;
	readonly declarations: Map<string, ts.Declaration>;
	readonly module_path: TypeScriptPropertyModuleResolverContract;
	readonly source_resolver: SourceFileResolverContract;
	readonly source_index: AstPropertySourceIndexContract;
	readonly ast_adapters: AstPropertySourceGraphAdapters;
};
