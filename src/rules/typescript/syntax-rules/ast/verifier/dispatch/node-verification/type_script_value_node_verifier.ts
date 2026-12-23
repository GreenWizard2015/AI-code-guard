import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { ObjectValueRulesContract } from "src/runtime_protocols";
import type { StructuredValueRulesContract } from "src/runtime_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _value node classification_, _value diagnostic reporting_. **/
export class TypeScriptValueNodeVerifier implements ASTSourceRuleContract {
	private readonly _structured_rules: StructuredValueRulesContract;
	private readonly _object_rules: ObjectValueRulesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _rule_ids: typeof RULE_IDS;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object assignment diagnostic_. **/
	private append_assign_diagnostic(assign_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = assign_request;
		const stage_timer = context.state().analysis.stage_timer;
		const assign = stage_timer.measure(`rule.${this._rule_ids.typescript_object_assign}`, () =>
			this._object_rules.object_assign(node),
		);
		if (assign) {
			context.for_node(node).append_rule(this._rule_ids.typescript_object_assign);
		}
	}

	/** Responsibilities: _object prototype diagnostics_. **/
	private append_prototype_diagnostics(prototype_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = prototype_request;
		const stage_timer = context.state().analysis.stage_timer;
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

	/** Responsibilities: _literal object access diagnostics_. **/
	private append_literal_access(literal_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = literal_request;
		if (node.kind !== ts.SyntaxKind.ElementAccessExpression) {
			return;
		}
		context.state().analysis.stage_timer.measure("rule.typescript-literal-object-access", () => {
			this._typescript.expression_construction.element_access_expression(node).visit(
				(element_access) => {
					const key = element_access.argumentExpression;
					if (key === undefined) {
						return;
					}
					const string_key = this._typescript.syntax.string_literal_like(key).visit(
						() => true,
						() => false,
					);
					if (string_key) {
						context.for_node(element_access).append_rule(this._rule_ids.typescript_literal_object_access);
					}
				},
				() => undefined,
			);
		});
	}

	/** Responsibilities: _value shape diagnostics_. **/
	private append_value_shapes(shape_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = shape_request;
		this.append_literal_access(shape_request);
		context.state().analysis.stage_timer.measure(`rule.${this._rule_ids.multiple_result_shapes}`, () => {
			if (this._structured_rules.structured_value(node)) {
				context.for_node(node).append_rule(this._rule_ids.multiple_result_shapes);
			}
		});
	}

	/** Responsibilities: _value verifier dependencies_. **/
	public constructor(
		structured_rules: StructuredValueRulesContract,
		object_rules: ObjectValueRulesContract,
		fake_object: FakeObjectContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._rule_ids = RULE_IDS;
		this._structured_rules = structured_rules;
		this._object_rules = object_rules;
		this._fake_object = fake_object;
		this._typescript = typescript;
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
			if (node.kind === ts.SyntaxKind.CallExpression) {
				this._typescript.expression_construction.call_expression(node).visit(
					(call) => {
						const call_request: TypeScriptNodeVerificationRequest = { node: call, context };
						this.append_assign_diagnostic(call_request);
						this.append_prototype_diagnostics(call_request);
					},
					() => undefined,
				);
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
