import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { TypeScriptClassMemberPolicy } from "src/model/typescript/type_script_class_member_policy";
import type { TemporaryResultAccessAdapterProtocol } from "src/parser/analysis/protocols";
import type { ClassDeclarationOptions } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptBuiltinMutationContract,
	TypeScriptClassDeclarationPredicatesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _class declaration rules_, _field policy rules_. **/
export class TypeScriptClassDeclarationRuleAnalyzer {
	private readonly _node: ts.Node;
	private readonly _context: RuleContextContract;
	private readonly _declaration_predicates: TypeScriptClassDeclarationPredicatesContract;
	private readonly _temporary_access: TemporaryResultAccessAdapterProtocol;
	private readonly _prototype_predicates: TypeScriptBuiltinMutationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _static callable member classification_. **/
	private static_callable_member(): boolean {
		return this._typescript.callable_declaration.method_declaration(this._node).visit(
			() => true,
			() => this.static_accessor_member(),
		);
	}

	/** Responsibilities: _static accessor classification_. **/
	private static_accessor_member(): boolean {
		const is_getter =
			this._typescript.callable_declaration.getter_declaration(this._node).visit(
				() => true,
				() => false,
			);
		if (is_getter) {
			return true;
		}
		return (
			this._typescript.callable_declaration.setter_declaration(this._node).visit(
				() => true,
				() => false,
			)
		);
	}

	/** Responsibilities: _static property member classification_. **/
	private static_property_member(): boolean {
		if (
			this._typescript.member_declaration.property_declaration(this._node).visit(
				() => true,
				() => false,
			)
		) {
			return true;
		}
		return false;
	}

	/** Responsibilities: _static member rule identification_. **/
	private static_rule_id(): string {
		if (this.static_callable_member()) {
			return RULE_IDS.typescript_static_method;
		}
		if (this.static_property_member()) {
			return RULE_IDS.typescript_static_field;
		}
		return "";
	}

	/** Responsibilities: _static member rule identification_. **/
	private append_static_ids(static_ids: string[]): void {
		const rule_id = this.static_rule_id();
		if (rule_id.length === 0) {
			return;
		}
		const timer = this._context.state().analysis.stage_timer;
		const is_static = timer.measure(`rule.${rule_id}`, () =>
			this._declaration_predicates.static_declaration(this._node),
		);
		if (is_static) {
			static_ids.push(rule_id);
		}
	}

	/** Responsibilities: _empty interface classification_. **/
	/** Responsibilities: _state member rule identification_. **/
	private append_member_ids(member_ids: string[]): void {
		const timer = this._context.state().analysis.stage_timer;
		if (
			timer.measure(`rule.${RULE_IDS.typescript_prototype_assignment}`, () =>
				this._prototype_predicates.prototype_assignment(this._node),
			)
		) {
			member_ids.push(RULE_IDS.typescript_prototype_assignment);
		}
		if (
			timer.measure(`rule.${RULE_IDS.temporary_result_access}`, () =>
				this._temporary_access.temporary_result_access(this._node),
			)
		) {
			member_ids.push(RULE_IDS.temporary_result_access);
		}
	}

	/** Responsibilities: _constructor state rule identification_. **/
	private append_constructor_ids(constructor_ids: string[]): void {
		const timer = this._context.state().analysis.stage_timer;
		if (
			timer.measure(`rule.${RULE_IDS.complex_constructor}`, () =>
				this._declaration_predicates.complex_constructor(this._node),
			)
		) {
			constructor_ids.push(RULE_IDS.complex_constructor);
		}
		if (
			timer.measure(`rule.${RULE_IDS.field_in_constructor}`, () =>
				this._declaration_predicates.complex_field(this._node),
			)
		) {
			constructor_ids.push(RULE_IDS.field_in_constructor);
		}
	}

	/** Responsibilities: _class declaration analysis initialization_. **/
	public constructor(options: ClassDeclarationOptions) {
		this._node = options.node;
		this._context = options.context;
		this._declaration_predicates = options.declaration_predicates;
		this._temporary_access = options.temporary_access;
		this._prototype_predicates = options.prototype_predicates;
		this._ast_adapters = options.ast_adapters;
		this._typescript = options.ast_adapters.typescript;
	}

	/** Responsibilities: _declaration shape rules_. **/
	public shape_rule_ids(shape_rule_ids: string[]): void {
		const timer = this._context.state().analysis.stage_timer;
		const is_empty = timer.measure(`rule.${RULE_IDS.empty_contract}`, () =>
			this._typescript.callable_declaration.interface_declaration(this._node).visit(
				(interface_declaration) =>
					interface_declaration.members.length === 0 && interface_declaration.heritageClauses === undefined,
				() => false,
			),
		);
		if (is_empty) {
			shape_rule_ids.push(RULE_IDS.empty_contract);
		}
		this.append_static_ids(shape_rule_ids);
	}

	/** Responsibilities: _declaration state rules_. **/
	public state_rule_ids(state_ids: string[]): void {
		this.append_member_ids(state_ids);
		this.append_constructor_ids(state_ids);
	}

	/** Responsibilities: _field policy rules_. **/
	public field_rule_ids(field_rule_ids: string[]): void {
		const context = this._context;
		const policy = new TypeScriptClassMemberPolicy(this._node, context.state().source.path_kinds, this._ast_adapters);
		const timer = context.state().analysis.stage_timer;
		const state = timer.measure("typescript.class-member-policy", () => policy.state());
		if (timer.measure(`rule.${RULE_IDS.typescript_explicit_visibility}`, () => state.requires_explicit_visibility)) {
			field_rule_ids.push(RULE_IDS.typescript_explicit_visibility);
		}
		if (timer.measure(`rule.${RULE_IDS.typescript_mutable_field}`, () => state.mutable)) {
			field_rule_ids.push(RULE_IDS.typescript_mutable_field);
		}
	}
}
