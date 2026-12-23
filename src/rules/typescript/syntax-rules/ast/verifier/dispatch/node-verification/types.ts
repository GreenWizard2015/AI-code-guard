import type { RuleContextContract } from "src/linting/types";
import type ts from "typescript";

/** Responsibilities: _rule-context node operation_. **/
export type RuleContextNodeRequest<NodeType extends ts.Node> = {
	readonly node: NodeType;
	readonly context: RuleContextContract;
};

/** Responsibilities: _undefined check construction request_. **/
export type UndefinedCheckConstructionRequest = {
	readonly source_context: RuleContextContract;
};

/** Responsibilities: _undefined diagnostic request_. **/
export type UndefinedDiagnosticRequest = {
	readonly undefined_node: ts.Node;
	readonly undefined_context: RuleContextContract;
};

/** Responsibilities: _semantic diagnostic request_. **/
export type SemanticDiagnosticRequest = {
	readonly semantic_node: ts.Node;
	readonly semantic_context: RuleContextContract;
};

/** Responsibilities: _test node rule request_. **/
export type TestNodeRuleRequest = {
	readonly test_node: ts.Node;
	readonly test_context: RuleContextContract;
};

/** Responsibilities: _TypeScript API alias operations_. **/
export interface TypeScriptApiAliasesAdapterProtocol {
	canonical_name(name: string): string;
	matches(api_name: string, candidate_name: string): boolean;
}

/** Responsibilities: _TypeScript syntax-node guard operations_. **/
export interface TypeScriptSyntaxNodeGuardContract {
	candidate(candidate_node: ts.Node): boolean;
	matches(candidate_node: ts.Node): boolean;
}

/** Responsibilities: _module name resolution status_. **/
export type TypeScriptModuleNameResolutionKind = "resolved" | "unresolved";

/** Responsibilities: _module name resolution state_. **/
export type TypeScriptModuleNameResolution = {
	readonly kind: TypeScriptModuleNameResolutionKind;
	readonly module_name: string;
};

/** Responsibilities: _module API import bindings_. **/
export type ModuleApiImportsState = {
	namespaces: Set<string>;
	functions: Set<string>;
	direct_imports: Map<string, string>;
	module_names: Map<string, string>;
};
