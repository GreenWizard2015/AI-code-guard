import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import { ObjectIntrinsicModel } from "src/linting/object_intrinsic_model";
import { StructuredValueRules } from "src/linting/structured_value_rules";
import { ExternalImportedTypes } from "src/linting/test-support/external_imported_types";
import { FakeObject } from "src/linting/test-support/fake_object";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import type { ObjectValueRulesContract } from "src/runtime_protocols";
import type { LintStageTimerContract, StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { RuleContextContract } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _value node classification_, _value diagnostic reporting_. **/
export class TypeScriptValueNodeVerifier implements ASTSourceRuleContract {
	private readonly _structured_rules: StructuredValueRules;
	private readonly _object_rules: ObjectValueRulesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _rule_ids: typeof RULE_IDS;

	/** Responsibilities: _object assignment diagnostic_. **/
	private append_assign_diagnostic(
		node: ts.CallExpression,
		context: RuleContextContract,
		stage_timer: LintStageTimerContract,
	): void {
		const assign = stage_timer.measure(`rule.${this._rule_ids.typescript_object_assign}`, () =>
			this._object_rules.object_assign(node),
		);
		if (assign) {
			context.for_node(node).append_rule(this._rule_ids.typescript_object_assign);
		}
	}

	/** Responsibilities: _object prototype diagnostics_. **/
	private append_prototype_diagnostics(
		node: ts.CallExpression,
		context: RuleContextContract,
		stage_timer: LintStageTimerContract,
	): void {
		const string_call = stage_timer.measure(`rule.${this._rule_ids.typescript_object_prototype_string}`, () =>
			this._object_rules.object_string(node),
		);
		if (string_call) {
			context.for_node(node).append_rule(this._rule_ids.typescript_object_prototype_string);
			return;
		}
		const method_call = stage_timer.measure(`rule.${this._rule_ids.typescript_object_method_call}`, () =>
			this._object_rules.object_method(node),
		);
		if (method_call) {
			context.for_node(node).append_rule(this._rule_ids.typescript_object_method_call);
		}
	}

	/** Responsibilities: _fake-object diagnostic_. **/
	private append_fake_object(fake_object_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = fake_object_request;
		const stage_timer = context.state().analysis.stage_timer;
		if (!context.state().source.test_file) {
			stage_timer.measure(`rule.${this._rule_ids.typescript_fake_object}`, () => {
				if (this._fake_object.fake_object(node)) {
					context.for_node(node).append_rule(this._rule_ids.typescript_fake_object);
				}
			});
		}
	}

	/** Responsibilities: _value shape diagnostics_. **/
	private append_value_shapes(shape_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = shape_request;
		const stage_timer = context.state().analysis.stage_timer;
		stage_timer.measure("rule.typescript-literal-object-access", () => {
			if (ts.isElementAccessExpression(node)) {
				const key = node.argumentExpression;
				if (key !== undefined && ts.isStringLiteralLike(key)) {
					context.for_node(node).append_rule(this._rule_ids.typescript_literal_object_access);
				}
			}
		});
		stage_timer.measure(`rule.${this._rule_ids.multiple_result_shapes}`, () => {
			if (this._structured_rules.structured_value(node)) {
				context.for_node(node).append_rule(this._rule_ids.multiple_result_shapes);
			}
		});
	}

	/** Responsibilities: _value verifier dependencies_. **/
	public constructor(declaration_index: TypeScriptObjectAliasDeclarationIndexContract) {
		this._rule_ids = RULE_IDS;
		const values: StaticExpressionValuesContract = new TypeScriptStaticExpressionValues(
			new TypeScriptStaticExpressionOperations(),
		);
		this._structured_rules = new StructuredValueRules(values);
		this._object_rules = new ObjectIntrinsicModel(values, declaration_index);
		this._fake_object = new FakeObject(new ExternalImportedTypes());
	}

	/** Responsibilities: _value verifier source activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _value diagnostic selection_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		const collect_diagnostics = (): void => {
			this.append_value_shapes(request);
			if (ts.isCallExpression(node)) {
				const stage_timer = context.state().analysis.stage_timer;
				this.append_assign_diagnostic(node, context, stage_timer);
				this.append_prototype_diagnostics(node, context, stage_timer);
			}
			this.append_fake_object(request);
		};
		const replayed = context.cached_rule_results(TypeScriptValueNodeVerifier.name, node, collect_diagnostics);
		if (replayed) {
			return;
		}
		collect_diagnostics();
	}
}
