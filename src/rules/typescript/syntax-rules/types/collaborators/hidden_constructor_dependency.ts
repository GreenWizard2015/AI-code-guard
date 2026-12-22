import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { ProjectClassBindingsContract } from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _project class construction rule_, _constructor scope violations_. **/
export class HiddenConstructorDependency implements ASTSourceRuleContract {
	private readonly _project_classes: ProjectClassBindingsContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _constructor scope detection_. **/
	private in_constructor(expression: ts.NewExpression): boolean {
		let current: ts.Node | undefined = expression.parent;
		while (current !== undefined) {
			if (this._callables.is_constructor_declaration(current)) {
				return true;
			}
			if (this._callables.is_function_like(current)) {
				return false;
			}
			if (this._callables.is_class_like(current)) {
				return false;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _zero-argument project construction diagnostics_. **/
	private verify_creation(expression: ts.NewExpression, context: RuleContextContract): void {
		if (expression.arguments !== undefined && expression.arguments.length > 0) {
			return;
		}
		if (!this._project_classes.project_class({ expression: expression.expression, context })) {
			return;
		}
		if (!this.in_constructor(expression)) {
			return;
		}
		context.for_node(expression).append_rule(RULE_IDS.hidden_constructor_dependency);
	}

	/** Responsibilities: _project class dependency_. **/
	public constructor(
		project_classes: ProjectClassBindingsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._project_classes = project_classes;
		this._callables = ast_adapters.declarations.callables;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _source rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _constructor project class verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (this._expression_shape.is_new_expression(request.node)) {
			this.verify_creation(request.node, request.context);
		}
	}
}
