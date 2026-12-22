import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptFileConstraintRuleRegistrationsContract,
	TypeScriptFileRuleRegistrationsContract,
	TypeScriptFileScopeRuleRegistrationsContract,
	TypeScriptFileSourceRuleRegistrationsContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptFileScopeRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_file_scope_rule_registrations";
import { TypeScriptFileSourceRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_file_source_rule_registrations";
import { TypeScriptFileConstraintRuleRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_file_constraint_rule_registrations";

/** Responsibilities: _file rule registration assembly_, _registration order_. **/
export class TypeScriptFileRuleRegistrations implements TypeScriptFileRuleRegistrationsContract {
	private readonly _scope_rules: TypeScriptFileScopeRuleRegistrationsContract;
	private readonly _source_rules: TypeScriptFileSourceRuleRegistrationsContract;
	private readonly _constraint_rules: TypeScriptFileConstraintRuleRegistrationsContract;

	/** Responsibilities: _file registration composition_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
		expression_names: ExpressionNamesContract,
	) {
		this._scope_rules = new TypeScriptFileScopeRuleRegistrations(registry, ast_adapters, path_adapter);
		this._source_rules = new TypeScriptFileSourceRuleRegistrations(registry, ast_adapters);
		this._constraint_rules = new TypeScriptFileConstraintRuleRegistrations(
			registry,
			registry_constructor,
			ast_adapters,
			path_adapter,
			expression_names,
		);
	}

	/** Responsibilities: _file rule registration sequence_. **/
	public register_all(): void {
		this._scope_rules.register_scope_rules();
		this._source_rules.register_source_rules();
		this._constraint_rules.register_constraints();
	}
}
