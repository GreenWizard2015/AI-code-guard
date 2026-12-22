import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import type { RuleContract } from "src/reporting_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { NamingCandidates, ObjectReturnNodes } from "src/typescript_analysis_types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type { TypeScriptNamingCandidateKind } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type ts from "typescript";

/** Responsibilities: _runtime fake object assembly dependencies_. **/
export type TypeScriptRuntimeFakeObjectAssemblyOptions = {
	readonly aliases: TypeScriptObjectAliasDeclarationIndexContract;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
	readonly expression_names: ExpressionNamesContract;
	readonly expression_aliases: TypeScriptExpressionAliasesContract;
	readonly values: StaticExpressionValuesContract;
};

/** Responsibilities: _context fake-object access_, _fake-object cache invalidation_. **/
export interface ObjectLiteralReturnFakeObjectCacheContract {
	fake_object(context: RuleContextContract): FakeObjectContract;
	clear(context: RuleContextContract): void;
}

/** Responsibilities: _object return violation analysis_. **/
export interface ObjectLiteralReturnAnalysisContract {
	append_violations(context: RuleContextContract, nodes: ObjectReturnNodes): void;
}

/** Responsibilities: _expression type-rule registration_. **/
export interface TypeScriptExpressionTypeRegistrationsContract {
	register(): void;
}

/** Responsibilities: _runtime AST rule registration_. **/
export interface TypeScriptRuntimeRegistrationsContract {
	syntax_verifier(type_guard_rule: RuleContract, bind_rule: RuleContract): ASTSourceRuleContract;
	register_context_rules(registry: ASTVerifierRegistrationContract): void;
	register_runtime_rules(registry: ASTVerifierRegistrationContract): void;
}

/** Responsibilities: _naming candidate eligibility contract_. **/
export interface TypeScriptNamingCandidateEligibilityContract {
	candidate_kind(candidate_node: ts.Node): TypeScriptNamingCandidateKind;
}

/** Responsibilities: _named type candidates_. **/
export interface TypeScriptNamingTypeCandidatesContract {
	candidates_for(type_declaration: ts.Node): NamingCandidates;
}

/** Responsibilities: _file scope rule registration_. **/
export interface TypeScriptFileScopeRuleRegistrationsContract {
	register_scope_rules(): void;
}

/** Responsibilities: _file source rule registration_. **/
export interface TypeScriptFileSourceRuleRegistrationsContract {
	register_source_rules(): void;
}

/** Responsibilities: _file constraint registration_. **/
export interface TypeScriptFileConstraintRuleRegistrationsContract {
	register_constraints(): void;
}

/** Responsibilities: _file rule registration_. **/
export interface TypeScriptFileRuleRegistrationsContract {
	register_all(): void;
}
