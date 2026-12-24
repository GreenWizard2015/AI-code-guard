import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { CALLABLE_TYPE_NAME } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import { RuleParameters } from "src/rule_parameters";
import type {
	CallableNestedGenericMarker,
	CallableTypeScriptAstNodeVisitor,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { RuleParameterName } from "src/types";
import type {
	TypeScriptFunctionTypeRuleRequest,
	TypeScriptNodeVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _callable type contracts_, _nested generic diagnostics_. **/
export class ASTTypeRules implements ASTSourceRuleContract {
	private readonly _nested_generic_cache: WeakMap<ts.TypeNode, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested generic detection_. **/
	private nested_generic_child(
		node: ts.Node,
		visit: CallableTypeScriptAstNodeVisitor,
		mark_nested: CallableNestedGenericMarker,
	): void {
		this._typescript.type_syntax.type_reference_node(node).visit(
			(type_reference) => {
				if (type_reference.typeArguments === undefined) {
					node.forEachChild(visit);
					return;
				}
				mark_nested();
				for (const argument of type_reference.typeArguments) {
					argument.forEachChild(visit);
				}
			},
			() => node.forEachChild(visit),
		);
	}

	/** Responsibilities: _nested generic detection_. **/
	private contains_nested_generic(type_node: ts.TypeNode): boolean {
		const cached = this._nested_generic_cache.get(type_node);
		if (cached !== undefined) {
			return cached;
		}
		let nested = false;
		const mark_nested = (): void => {
			nested = true;
		};
		const visit = (node: ts.Node): void => this.nested_generic_child(node, visit, mark_nested);
		type_node.forEachChild(visit);
		this._nested_generic_cache.set(type_node, nested);
		return nested;
	}

	/** Responsibilities: _parenthesized type owner_. **/
	private parenthesized_type_parent(start: ts.Node): ts.Node {
		let owner = start;
		while (true) {
			const next_owner = this._typescript.type_syntax.parenthesized_type_node(owner).visit(
				(parenthesized) => parenthesized.parent,
				() => owner,
			);
			if (next_owner === owner) {
				return owner;
			}
			owner = next_owner;
		}
	}

	/** Responsibilities: _callback size owner label_. **/
	private callback_owner_name(owner: ts.Node): string {
		return this._typescript.member_declaration.type_alias_declaration(owner).visit(
			(alias) => alias.name.text,
			() =>
				this._typescript.member_declaration.property_signature(owner).visit(
					(property) => property.name.getText(property.getSourceFile()),
					() =>
						this._typescript.member_declaration.property_declaration(owner).visit(
							(property) => property.name.getText(property.getSourceFile()),
							() => {
								throw new Error("Unsupported callback size owner.");
							},
						),
				),
		);
	}

	/** Responsibilities: _callback size owner eligibility_. **/
	private callback_size_owner(owner: ts.Node): boolean {
		return this._typescript.member_declaration.type_alias_declaration(owner).visit(
			() => true,
			() =>
				this._typescript.member_declaration.property_signature(owner).visit(
					() => true,
					() =>
						this._typescript.member_declaration.property_declaration(owner).visit(
							() => true,
							() => false,
						),
				),
		);
	}

	/** Responsibilities: _function type rule input_. **/
	/** Responsibilities: _callback contract size diagnosis_. **/
	private append_callback_size(request: TypeScriptFunctionTypeRuleRequest): void {
		const { node, owner, context } = request;
		if (node.parameters.length <= 3) {
			return;
		}
		if (!this.callback_size_owner(owner)) {
			return;
		}
		const name = this.callback_owner_name(owner);
		context.for_node(node).append_parameterized_rule(
			RULE_IDS.callback_contract_size,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Name, name],
					[RuleParameterName.Count, String(node.parameters.length)],
				]),
			),
		);
	}

	/** Responsibilities: _nested generic diagnosis_. **/
	private append_nested_generic(node: ts.TypeReferenceNode, request: TypeScriptNodeVerificationRequest): void {
		if (node.typeArguments === undefined || !this.contains_nested_generic(node)) {
			return;
		}
		const parent = this.parenthesized_type_parent(node.parent);
		const nested_parent = this._typescript.type_syntax.type_reference_node(parent).visit(
			(type_reference) => type_reference.typeArguments !== undefined,
			() => false,
		);
		if (nested_parent) {
			return;
		}
		request.context.for_node(node).append_rule(RULE_IDS.nested_generic_type);
	}

	/** Responsibilities: _function type verification_. **/
	private verify_function_type(node: ts.FunctionTypeNode, function_context: TypeScriptNodeVerificationRequest): void {
		const owner = this.parenthesized_type_parent(node.parent);
		const is_callable_alias = this._typescript.member_declaration.type_alias_declaration(owner).visit(
			(alias) => alias.name.text.startsWith(CALLABLE_TYPE_NAME),
			() => false,
		);
		const function_request: TypeScriptFunctionTypeRuleRequest = {
			node,
			owner,
			context: function_context.context,
			callable_alias: is_callable_alias,
		};
		const stage_timer = function_context.context.state().analysis.stage_timer;
		stage_timer.measure("rule.callable-type-alias.typescript", () => {
			if (!function_request.callable_alias) {
				function_context.context.for_node(node).append_rule(RULE_IDS.callable_type_alias);
			}
		});
		stage_timer.measure(`rule.${RULE_IDS.callback_contract_size}`, () => this.append_callback_size(function_request));
	}

	/** Responsibilities: _type analysis cache initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._nested_generic_cache = new WeakMap<ts.TypeNode, boolean>();
		this._typescript = typescript;
	}

	/** Responsibilities: _type rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _type node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node } = request;
		this._typescript.callable_declaration.function_type_node(node).visit(
			(function_type) => this.verify_function_type(function_type, request),
			() => undefined,
		);
		this._typescript.type_syntax.type_reference_node(node).visit(
			(type_reference) =>
				request.context
					.state()
					.analysis.stage_timer.measure(`rule.${RULE_IDS.nested_generic_type}`, () =>
						this.append_nested_generic(type_reference, request),
					),
			() => undefined,
		);
	}
}
