import { JEST_ANY, JEST_INSTANCE, JEST_SHAPES } from "src/constants";
import type { JestMatcherAccessContract } from "src/testing_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest type assertions matching_, _instance matchers identification_. **/
export class JestTypeAssertionMatcher {
	private readonly _shape_matchers: ReadonlySet<string>;
	private readonly _matcher_access: JestMatcherAccessContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _owned Jest any matcher_. **/
	private owned_any_matcher(
		expected: ts.Expression,
		assertion: ts.CallExpression,
		alias_index: TypeScriptExpressionAliasesContract,
	): boolean {
		if (!this._expression_shape.is_call_expression(expected)) {
			return false;
		}
		if (!this._expression_shape.is_property_access(expected.expression)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expected.expression.expression)) {
			return false;
		}
		if (!alias_index.receiver({ expression: expected.expression.expression, node: assertion })) {
			return false;
		}
		return expected.expression.name.text === JEST_ANY;
	}

	/** Responsibilities: _Jest any matchers identification_. **/
	private is_any_matcher(node: ts.CallExpression, aliases: TypeScriptExpressionAliasesContract): boolean {
		for (const expected of node.arguments) {
			return this.owned_any_matcher(expected, node, aliases);
		}
		return false;
	}

	/** Responsibilities: _matcher access ownership_. **/
	public constructor(matcher_access: JestMatcherAccessContract, ast: TypeScriptAstExpressionAdapterDependencies) {
		this._shape_matchers = JEST_SHAPES;
		this._matcher_access = matcher_access;
		this._expression_shape = ast.shape;
	}

	/** Responsibilities: _public operation_. **/
	public instance_matcher(expression: ts.Expression): boolean {
		return this._matcher_access.member_name(expression) === JEST_INSTANCE;
	}

	/** Responsibilities: _identification supported Jest type_. **/
	public matches(node: ts.CallExpression, aliases: TypeScriptExpressionAliasesContract): boolean {
		if (this.instance_matcher(node.expression)) {
			return true;
		}
		const matcher = this._matcher_access.member_name(node.expression);
		if (!this._shape_matchers.has(matcher)) {
			return false;
		}
		return this.is_any_matcher(node, aliases);
	}
}
