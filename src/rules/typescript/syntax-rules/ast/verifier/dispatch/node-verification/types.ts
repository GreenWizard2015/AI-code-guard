import type { RuleContextContract } from "src/linting/types";
import type {
	ModuleApiImportsState,
	TypeScriptModuleNameResolution,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_ambient_api_binding_protocols";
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

/** Responsibilities: _ambient API binding maps_. **/
export type AmbientApiBindings = ReadonlyMap<string, string>;

export type AmbientApiCandidateNames = {
	candidates: Set<string>;
	declarations: Set<string>;
};

export type CallableImportedBindingUsage = (binding: ts.Identifier, state: ModuleApiImportsState) => boolean;

export type CallableGlobalApiModule = (
	expression: ts.Expression,
	target: ts.Identifier,
) => TypeScriptModuleNameResolution;

/** Responsibilities: _source ambient API binding cache_. **/
export type AmbientApiBindingsBySource = WeakMap<ts.SourceFile, AmbientApiBindings>;
