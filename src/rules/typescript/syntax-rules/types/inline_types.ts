import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { RuleParameters } from "src/rule_parameters";
import { InlineTypeShapeClassifier } from "src/rules/typescript/syntax-rules/types/inline_type_shape_classifier";
import type { AdapterDependencyFieldCountPolicyContract } from "src/rules/typescript/syntax-rules/types/types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TestPathKind } from "src/types";
import { RuleParameterName } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

type InlineViolationFlags = { object: boolean; union: boolean; generic: boolean; field_count: number };
/** Responsibilities: _inline type classification_, _nested object diagnostics_. **/
export class InlineTypes implements ASTSourceRuleContract {
	private readonly _object_violation_cache: WeakMap<ts.Node, boolean>;
	private readonly _object_rule_id: string;
	private readonly _union_rule_id: string;
	private readonly _generic_rule_id: string;
	private readonly _field_count_id: string;
	private readonly _shape_classifier: InlineTypeShapeClassifier;
	private readonly _field_policy: AdapterDependencyFieldCountPolicyContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _cached inline object classification_. **/
	private object_violation(candidate: ts.Node): boolean {
		const cached = this._object_violation_cache.get(candidate);
		if (cached !== undefined) {
			return cached;
		}
		const violation = this._shape_classifier.object_violation(candidate);
		this._object_violation_cache.set(candidate, violation);
		return violation;
	}

	/** Responsibilities: _inline type field count_. **/
	private field_count(declaration: ts.Node): number {
		const interface_declaration = this._typescript.callable_declaration.interface_declaration(declaration).visit(
			() => true,
			() => false,
		);
		const type_alias = this._typescript.member_declaration.type_alias_declaration(declaration).visit(
			() => true,
			() => false,
		);
		if (!interface_declaration && !type_alias) {
			return 0;
		}
		if (this._field_policy.exempt(declaration)) {
			return 0;
		}
		return this._shape_classifier.type_members(declaration).filter((member) =>
			this._typescript.member_declaration.property_signature(member).visit(
				() => true,
				() => false,
			),
		).length;
	}

	/** Responsibilities: _inline violation classification_. **/
	private violation_flags(source_node: ts.Node, stage_timer: LintStageTimerContract): InlineViolationFlags {
		const object = stage_timer.measure(`rule.${this._object_rule_id}`, () => this.object_violation(source_node));
		const union = stage_timer.measure(`rule.${this._union_rule_id}`, () =>
			this._typescript.type_syntax.union_type_node(source_node).visit(
				(union_node) => this._shape_classifier.inline_union(union_node),
				() => false,
			),
		);
		const generic = stage_timer.measure(`rule.${this._generic_rule_id}`, () =>
			this._typescript.type_syntax.type_literal_node(source_node).visit(
				(type_literal) => this._shape_classifier.generic_type_node(type_literal),
				() => false,
			),
		);
		const field_count = stage_timer.measure(`rule.${this._field_count_id}`, () => this.field_count(source_node));
		return {
			object,
			union,
			generic,
			field_count,
		};
	}

	/** Responsibilities: _inline violation creation_. **/
	private append_flagged_violations(node: ts.Node, context: RuleContextContract, flags: InlineViolationFlags): void {
		if (flags.object) {
			context.for_node(node).append_rule(this._object_rule_id);
		}
		if (flags.union) {
			context.for_node(node).append_rule(this._union_rule_id);
		}
		if (flags.generic) {
			context.for_node(node).append_rule(this._generic_rule_id);
		}
		if (flags.field_count > 10) {
			context
				.for_node(node)
				.append_parameterized_rule(
					this._field_count_id,
					new RuleParameters(
						new Map<RuleParameterName, string>([[RuleParameterName.Count, String(flags.field_count)]]),
					),
				);
		}
	}

	/** Responsibilities: _inline violation presence_. **/
	private has_violation(flags: InlineViolationFlags): boolean {
		if (flags.object || flags.union) {
			return true;
		}
		if (flags.generic) {
			return true;
		}
		return flags.field_count > 10;
	}

	/** Responsibilities: _inline rule configuration_, _parent predicate configuration_. **/
	public constructor(
		field_policy: AdapterDependencyFieldCountPolicyContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._typescript = typescript;
		this._object_violation_cache = new WeakMap<ts.Node, boolean>();
		this._field_policy = field_policy;
		this._object_rule_id = RULE_IDS.typescript_inline_object_type;
		this._union_rule_id = RULE_IDS.typescript_inline_union_type;
		this._generic_rule_id = RULE_IDS.inline_generic_type;
		this._field_count_id = RULE_IDS.type_field_count;
		this._shape_classifier = new InlineTypeShapeClassifier(typescript);
	}
	/** Responsibilities: _inline type violation processing_. **/
	public append_node(analyzed_node: ts.Node, context: RuleContextContract): void {
		const flags = this.violation_flags(analyzed_node, context.state().analysis.stage_timer);
		if (!this.has_violation(flags)) {
			return;
		}
		this.append_flagged_violations(analyzed_node, context, flags);
	}

	/** Responsibilities: _inline rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _inline type node dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const flags = this.violation_flags(request.node, request.context.state().analysis.stage_timer);
		if (request.context.state().source.path_kinds.has(TestPathKind.TypeScriptTestFile)) {
			if (flags.generic) {
				request.context.for_node(request.node).append_rule(this._generic_rule_id);
			}
			return;
		}
		this.append_flagged_violations(request.node, request.context, flags);
	}
}
