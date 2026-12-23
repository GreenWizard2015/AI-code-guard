import { TypeScriptConditionExpression } from "src/parser/internals/type_script_condition_expression";
import { TypeScriptBindingAliases } from "src/parser/type_script_binding_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import type { TypeScriptExpressionOperatorContext } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/core/types";
import { DynamicBindingNames } from "src/rules/typescript/syntax-rules/expressions/operators/dynamic_binding_names";
import { TypeScriptCallableOperatorAnalysis } from "src/rules/typescript/syntax-rules/expressions/operators/type_script_callable_operator_analysis";
import { TypeScriptExpressionOperatorRules } from "src/rules/typescript/syntax-rules/expressions/operators/type_script_expression_operator_rules";
import { TypeScriptMembershipAliasCandidates } from "src/rules/typescript/syntax-rules/expressions/operators/type_script_membership_alias_candidates";
import { TypeScriptMembershipAliasObjectValues } from "src/rules/typescript/syntax-rules/expressions/operators/type_script_membership_alias_object_values";
import { TypeScriptMembershipAliasScopeCollector } from "src/rules/typescript/syntax-rules/expressions/operators/type_script_membership_alias_scope_collector";
import type { TypeScriptCallableOperatorAnalysisContract } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptStructuralDowncastContract } from "src/rules/typescript/syntax-rules/expressions/protocols";
import { TypeScriptLocalBindingShadowing } from "src/rules/typescript/syntax-rules/types/structural/type_script_local_binding_shadowing";
import { TypeScriptStructuralDowncast } from "src/rules/typescript/syntax-rules/types/structural/type_script_structural_downcast";
import type { TypeScriptTypeRuleIndexOptions } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionRuleContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _expression operator context_, _operator rule assembly_. **/
export class TypeScriptExpressionOperators {
	private readonly _indexes: TypeScriptTypeRuleIndexOptions;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _protocol downcast analysis_. **/
	private protocol_downcast(): TypeScriptStructuralDowncastContract {
		return new TypeScriptStructuralDowncast(
			new TypeScriptLocalBindingShadowing(this._ast_adapters.typescript),
			this._ast_adapters.typescript,
		);
	}

	/** Responsibilities: _operator rule composition_. **/
	private compose_rules(
		context: TypeScriptExpressionOperatorContext,
		callable_analysis: TypeScriptCallableOperatorAnalysisContract,
		protocol_downcast: TypeScriptStructuralDowncastContract,
	): TypeScriptExpressionRuleContract {
		const binding_names = new DynamicBindingNames(this._ast_adapters);
		const object_values = new TypeScriptMembershipAliasObjectValues(this._ast_adapters.typescript);
		const membership_candidates = new TypeScriptMembershipAliasCandidates(
			new TypeScriptBindingAliases(context.expression_names),
			binding_names,
			this._ast_adapters.typescript,
			object_values,
		);
		const alias_scope_collector = new TypeScriptMembershipAliasScopeCollector(
			this._ast_adapters.typescript,
			membership_candidates,
			object_values,
		);
		return new TypeScriptExpressionOperatorRules({
			alias_scope_collector,
			membership_candidates,
			condition_expression: context.condition_expression,
			callable_analysis,
			protocol_downcast,
			typescript: this._ast_adapters.typescript,
		});
	}

	/** Responsibilities: _expression operator initialization_. **/
	public constructor(indexes: TypeScriptTypeRuleIndexOptions, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._indexes = indexes;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _operator context creation_. **/
	public context(): TypeScriptExpressionOperatorContext {
		return {
			expression_names: new TypeScriptExpressionNames(),
			condition_expression: new TypeScriptConditionExpression(this._ast_adapters.typescript),
			scope_index: new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
		};
	}

	/** Responsibilities: _operator rules creation_. **/
	public rules(context: TypeScriptExpressionOperatorContext): TypeScriptExpressionRuleContract {
		const callable_analysis = new TypeScriptCallableOperatorAnalysis({
			condition_expression: context.condition_expression,
			declaration_index: this._indexes.declaration_index,
			expression_names: context.expression_names,
			scope_index: context.scope_index,
			ast_adapters: this._ast_adapters,
		});
		const protocol_downcast = this.protocol_downcast();
		return this.compose_rules(context, callable_analysis, protocol_downcast);
	}
}
