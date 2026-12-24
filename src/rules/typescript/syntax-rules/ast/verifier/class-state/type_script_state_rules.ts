import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import { TypeScriptStateMemberSelector } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_state_member_selector";
import type {
	TypeScriptStateNodeVisitorContract,
	TypeScriptStateRuleAdapters,
} from "src/rules/typescript/syntax-rules/ast/verifier/class-state/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _contract implementation field diagnostics_, _contract accessor diagnostics_, _member state diagnostics_. **/
export class TypeScriptStateRules implements ASTSourceRuleContract, TypeScriptStateNodeVisitorContract {
	private readonly _contract_field_rule: DiagnosticRuleContract;
	private readonly _contract_getter_rule: DiagnosticRuleContract;
	private readonly _member_selector: TypeScriptStateMemberSelector;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _member diagnostic materialization_. **/
	private append_member_rules(member_node: ts.Node, member_context: RuleContextContract): void {
		const rules = this._member_selector.member_rules(member_node, member_context.state().source.test_file);
		for (const rule of rules) {
			member_context.for_node(member_node).append_diagnostic_rule(rule);
		}
	}

	/** Responsibilities: _getter diagnostic timing_. **/
	private append_getter_diagnostics(getter_node: ts.Node, getter_context: RuleContextContract): boolean {
		return getter_context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_getter}`, () => {
			if (!this._callables.is_get_accessor(getter_node)) {
				return false;
			}
			this.append_member_rules(getter_node, getter_context);
			return true;
		});
	}

	/** Responsibilities: _setter diagnostic timing_. **/
	private append_setter_diagnostics(setter_node: ts.Node, setter_context: RuleContextContract): boolean {
		return setter_context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_setter}`, () => {
			if (!this._callables.is_set_accessor(setter_node)) {
				return false;
			}
			this.append_member_rules(setter_node, setter_context);
			return true;
		});
	}

	/** Responsibilities: _state rule setup_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		const { declarations, module_analysis, compiler, typescript } = ast_adapters;
		this._callables = declarations.callables;
		const adapters: TypeScriptStateRuleAdapters = {
			callables: declarations.callables,
			members: declarations.members,
			named: declarations.named,
			type_nodes: module_analysis.type_nodes,
			modifiers: compiler.modifiers,
			syntax: typescript.syntax,
			type_syntax: typescript.type_syntax,
		};
		const getter_rule = new DiagnosticRule(RULE_IDS.typescript_getter);
		const setter_rule = new DiagnosticRule(RULE_IDS.typescript_setter);
		const public_state_rule = new DiagnosticRule(RULE_IDS.public_state_exposure);
		this._member_selector = new TypeScriptStateMemberSelector(adapters, getter_rule, setter_rule, public_state_rule);
		this._contract_field_rule = new DiagnosticRule(RULE_IDS.public_field_on_contract_implementation);
		this._contract_getter_rule = new DiagnosticRule(RULE_IDS.typescript_contract_getter);
	}

	/** Responsibilities: _state rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _contract implementation field diagnostics_. **/
	public class_declaration(class_node: ts.ClassDeclaration, class_context: RuleContextContract): void {
		class_context
			.state()
			.analysis.stage_timer.measure("rule.public-field-on-contract-implementation.typescript", () => {
				for (const field of this._member_selector.implemented_class_fields(class_node)) {
					class_context.for_node(field).append_diagnostic_rule(this._contract_field_rule);
				}
			});
	}

	/** Responsibilities: _contract accessor diagnostics_. **/
	public interface_declaration(interface_node: ts.InterfaceDeclaration, interface_context: RuleContextContract): void {
		interface_context.state().analysis.stage_timer.measure("rule.typescript-contract-getter", () => {
			for (const getter of this._member_selector.contract_getters(interface_node)) {
				interface_context.for_node(getter).append_diagnostic_rule(this._contract_getter_rule);
			}
		});
	}

	/** Responsibilities: _accessor diagnostics_. **/
	public member(member_node: ts.Node, member_context: RuleContextContract): void {
		if (this.append_getter_diagnostics(member_node, member_context)) {
			return;
		}
		if (this.append_setter_diagnostics(member_node, member_context)) {
			return;
		}
		this.append_member_rules(member_node, member_context);
	}

	/** Responsibilities: _state node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._member_selector.visit(request.node, request.context, this);
	}
}
