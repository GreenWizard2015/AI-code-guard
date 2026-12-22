import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import { UPPER_SNAKE_CASE_PATTERN } from "src/rules/constants";
import { RuleParameterName } from "src/types";
import { RuleParameters } from "src/rule_parameters";
import type { RuleContextContract } from "src/linting/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptModuleDeclarationScope } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/type_script_module_declaration_scope";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { NodeFlags } from "typescript";
import type ts from "typescript";

/** Responsibilities: _module constant naming_, _module variable prohibition_. **/
export class TypeScriptModuleDeclarationNaming implements ASTSourceRuleContract {
	private readonly _module_scope: TypeScriptModuleDeclarationScope;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _binding name collection_. **/
	private append_binding_names(name: ts.BindingName, context: RuleContextContract, constant: boolean): void {
		if (this._expression_shape.is_identifier(name)) {
			this.append_binding_name(name, context, constant);
			return;
		}
		for (const element of name.elements) {
			if (!this._expression_shape.is_omitted_expression(element)) {
				this.append_binding_names(element.name, context, constant);
			}
		}
	}

	/** Responsibilities: _single module binding naming_. **/
	private append_binding_name(name: ts.Identifier, context: RuleContextContract, constant: boolean): void {
		const timer = context.state().analysis.stage_timer;
		if (constant) {
			timer.measure(`rule.${RULE_IDS.typescript_module_constant_case}`, () => {
				if (!UPPER_SNAKE_CASE_PATTERN.test(name.text) && !name.text.startsWith("_")) {
					context
						.for_node(name)
						.append_parameterized_rule(
							RULE_IDS.typescript_module_constant_case,
							new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, name.text]])),
						);
				}
			});
			return;
		}
		context
			.for_node(name)
			.append_parameterized_rule(
				RULE_IDS.typescript_module_variable,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, name.text]])),
			);
	}

	/** Responsibilities: _module variable node verification_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._module_scope = new TypeScriptModuleDeclarationScope(ast_adapters.declarations);
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _module naming activation_. **/
	public active_for(source_code: string): boolean {
		const declaration_markers = ["const", "let", "var", "using"];
		for (const marker of declaration_markers) {
			if (source_code.includes(marker)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _module variable node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_module_variable}`, () => {
			this._module_scope.declaration_statement(node).visit(
				() => undefined,
				({ declaration, statement }) => {
					if (!this._module_scope.module_scope(statement)) {
						return;
					}
					const constant = (statement.declarationList.flags & NodeFlags.Const) !== 0;
					this.append_binding_names(declaration.name, context, constant);
				},
			);
		});
	}
}
