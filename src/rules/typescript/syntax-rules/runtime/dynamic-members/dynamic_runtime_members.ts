import { ObjectIntrinsicModel } from "src/linting/object_intrinsic_model";
import type { TypeScriptStaticExpressionScopeIndexContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { DynamicRuntimeMemberAliasAnalysis } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/dynamic_runtime_member_alias_analysis";
import { DynamicRuntimeMemberExpressions } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/dynamic_runtime_member_expressions";
import type { DynamicMemberAliasSite } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/types";
import type { ExpressionNamesContract, ObjectValueRulesContract } from "src/runtime_protocols";
import type { DynamicRuntimeMembersContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _dynamic member operation state_, _dynamic usage classification_. **/
export class DynamicRuntimeMembers implements DynamicRuntimeMembersContract {
	private readonly _owners: ReadonlySet<string>;
	private readonly _call_names: ReadonlySet<string>;
	private readonly _object_rules: ObjectValueRulesContract;
	private readonly _static_values: StaticExpressionValuesContract;
	private readonly _aliases: DynamicRuntimeMemberAliasAnalysis;
	private readonly _member_expressions: DynamicRuntimeMemberExpressions;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _element access owner recognition_. **/
	private element_owner(element_site: DynamicMemberAliasSite): boolean {
		const element_expression = element_site.expression;
		if (!this._expression_shape.is_element_access(element_expression)) {
			return false;
		}
		const owner_site: DynamicMemberAliasSite = {
			expression: element_expression.expression,
			node: element_site.node,
		};
		const owner_name = this._member_expressions.member_name(element_expression.expression);
		const static_owner = this._member_expressions.static_element_owner(element_expression);
		if (!static_owner && !this._owners.has(owner_name)) {
			return this._aliases.direct_receiver(owner_site);
		}
		return this._aliases.owner(owner_site, owner_name, this._owners);
	}

	/** Responsibilities: _dynamic member access recognition_. **/
	private dynamic_member(access_site: DynamicMemberAliasSite): boolean {
		if (this._aliases.direct_receiver(access_site)) {
			return true;
		}
		if (this._expression_shape.is_property_access(access_site.expression)) {
			const property_site: DynamicMemberAliasSite = {
				expression: access_site.expression.expression,
				node: access_site.node,
			};
			const owner_name = this._member_expressions.member_name(property_site.expression);
			return this._aliases.owner(property_site, owner_name, this._owners);
		}
		if (this._expression_shape.is_element_access(access_site.expression)) {
			return this.element_owner(access_site);
		}
		return false;
	}

	/** Responsibilities: _dynamic invocation recognition_. **/
	private dynamic_invocation(call_target: ts.Expression, invocation: ts.Node): boolean {
		if (!this._expression_shape.is_identifier(call_target)) {
			return this.dynamic_member({ expression: call_target, node: invocation });
		}
		if (this._call_names.has(call_target.text)) {
			return true;
		}
		const alias_site: DynamicMemberAliasSite = { expression: call_target, node: invocation };
		if (this._aliases.proxy_receiver(alias_site)) {
			return true;
		}
		return this._aliases.member(alias_site);
	}

	/** Responsibilities: _nested property usage classification_. **/
	private nested_property_use(property_candidate: ts.Node): boolean {
		const parent_kind = property_candidate.parent.kind;
		if (parent_kind === ts.SyntaxKind.CallExpression) {
			return true;
		}
		if (parent_kind === ts.SyntaxKind.NewExpression) {
			return true;
		}
		if (parent_kind === ts.SyntaxKind.PropertyAccessExpression) {
			return true;
		}
		return parent_kind === ts.SyntaxKind.ElementAccessExpression;
	}

	/** Responsibilities: _dynamic property usage recognition_. **/
	private dynamic_property(property_candidate: ts.Node): boolean {
		if (this._expression_shape.is_property_access(property_candidate)) {
			if (this.nested_property_use(property_candidate)) {
				return false;
			}
			return this.dynamic_member({ expression: property_candidate, node: property_candidate });
		}
		if (this._expression_shape.is_element_access(property_candidate)) {
			if (this.nested_property_use(property_candidate)) {
				return false;
			}
			return this.dynamic_member({ expression: property_candidate, node: property_candidate });
		}
		return false;
	}

	/** Responsibilities: _call expression recognition_. **/
	private call_expression(candidate_node: ts.Node): boolean {
		if (!this._expression_shape.is_call_expression(candidate_node)) {
			return false;
		}
		if (this._object_rules.object_has_own(candidate_node)) {
			return true;
		}
		if (this._object_rules.object_method(candidate_node)) {
			return true;
		}
		return this.dynamic_invocation(candidate_node.expression, candidate_node);
	}

	/** Responsibilities: _dynamic member analysis initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		scope_index: TypeScriptStaticExpressionScopeIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._expression_shape = ast_adapters.expressions.shape;
		this._owners = new Set(["Reflect", "Proxy"]);
		this._call_names = new Set(["Proxy"]);
		this._static_values = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(expression_names, ast_adapters.expressions),
			scope_index,
			expression_names,
			new TypeScriptExpressionAliases("", declaration_index, expression_names, ast_adapters.expressions),
			declaration_index,
		);
		this._object_rules = new ObjectIntrinsicModel(
			this._static_values,
			declaration_index,
			expression_names,
			ast_adapters,
		);
		this._member_expressions = new DynamicRuntimeMemberExpressions(this._static_values, ast_adapters.expressions.shape);
		this._aliases = new DynamicRuntimeMemberAliasAnalysis(
			declaration_index,
			expression_names,
			this._static_values,
			ast_adapters,
		);
	}

	/** Responsibilities: _dynamic runtime member usage_. **/
	public matches(candidate_node: ts.Node): boolean {
		if (candidate_node.kind === ts.SyntaxKind.CallExpression) {
			return this.call_expression(candidate_node);
		}
		if (candidate_node.kind === ts.SyntaxKind.NewExpression) {
			if (!this._expression_shape.is_new_expression(candidate_node)) {
				return false;
			}
			return this.dynamic_invocation(candidate_node.expression, candidate_node);
		}
		return this.dynamic_property(candidate_node);
	}

	/** Responsibilities: _dynamic member call_. **/
	public call(invocation: ts.CallExpression): boolean {
		return this.dynamic_invocation(invocation.expression, invocation);
	}

	/** Responsibilities: _dynamic member construction_. **/
	public construct(construction: ts.NewExpression): boolean {
		return this.dynamic_invocation(construction.expression, construction);
	}
}
