import type { ValueRulesContract } from "src/analysis_protocols";
import type { RuleContextContract } from "src/linting/types";
import type { TemporaryResultAccessAdapterProtocol } from "src/parser/analysis/protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { FieldWriteTargetContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptModuleSyntaxAdapterProtocol,
	TypeScriptTypeSyntaxClassifierAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptBuiltinMutationContract,
	TypeScriptClassDeclarationPredicatesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _class declaration analysis inputs_. **/
export type ClassDeclarationOptions = {
	readonly node: ts.Node;
	readonly context: RuleContextContract;
	readonly declaration_predicates: TypeScriptClassDeclarationPredicatesContract;
	readonly temporary_access: TemporaryResultAccessAdapterProtocol;
	readonly prototype_predicates: TypeScriptBuiltinMutationContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _class node rule inputs_. **/
export type ClassNodeRulesOptions = {
	readonly value_rules: ValueRulesContract;
	readonly prototype_predicates: TypeScriptBuiltinMutationContract;
	readonly declaration_predicates: TypeScriptClassDeclarationPredicatesContract;
	readonly temporary_access: TemporaryResultAccessAdapterProtocol;
	readonly field_write_targets: FieldWriteTargetContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _state member selection dependencies_. **/
export type TypeScriptStateRuleAdapters = {
	readonly callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	readonly members: TypeScriptAstMemberDeclarationAdapterProtocol;
	readonly named: TypeScriptAstNamedDeclarationAdapterProtocol;
	readonly type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	readonly modifiers: TypeScriptAstModifierAdapterProtocol;
	readonly syntax: TypeScriptModuleSyntaxAdapterProtocol;
	readonly type_syntax: TypeScriptTypeSyntaxClassifierAdapterProtocol;
};

/** Responsibilities: _state node classification results_. **/
export interface TypeScriptStateNodeVisitorContract {
	class_declaration(node: ts.ClassDeclaration, context: RuleContextContract): void;
	interface_declaration(node: ts.InterfaceDeclaration, context: RuleContextContract): void;
	member(node: ts.Node, context: RuleContextContract): void;
}
