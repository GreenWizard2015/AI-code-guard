import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _expect expression normalization_, _assertion chain traversal_. **/
export class JestAssertionChain {
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _single assertion wrapper removal_. **/
	private wrapped_expression(candidate: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(candidate)) {
			return candidate.expression;
		}
		if (this._expression_wrappers.is_non_null(candidate)) {
			return candidate.expression;
		}
		if (this._expression_wrappers.is_as_expression(candidate)) {
			return candidate.expression;
		}
		if (this._expression_wrappers.is_type_assertion(candidate)) {
			return candidate.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(candidate)) {
			return candidate.expression;
		}
		return candidate;
	}

	/** Responsibilities: _assertion chain parent discovery_. **/
	private assertion_parent(assertion: ts.Expression): ts.Expression {
		let current = assertion;
		while (true) {
			const parent = this.next_parent(current);
			if (parent === current) {
				return current;
			}
			current = parent;
		}
	}

	/** Responsibilities: _assertion parent traversal_. **/
	private next_parent(child: ts.Expression): ts.Expression {
		if (this.member_chain_parent(child)) {
			if (child.parent === undefined || !this._expression_wrappers.is_expression(child.parent)) {
				return child;
			}
			return child.parent;
		}
		const parent = child.parent;
		if (parent === undefined || !this._expression_wrappers.is_expression(parent)) {
			return child;
		}
		if (!this.is_wrapper(parent)) {
			return child;
		}
		return parent;
	}

	/** Responsibilities: _assertion wrapper classification_. **/
	private is_wrapper(wrapper_expression: ts.Expression): boolean {
		if (this._expression_wrappers.is_parenthesized_expression(wrapper_expression)) {
			return true;
		}
		if (this._expression_wrappers.is_non_null(wrapper_expression)) {
			return true;
		}
		if (this._expression_wrappers.is_as_expression(wrapper_expression)) {
			return true;
		}
		if (this._expression_wrappers.is_type_assertion(wrapper_expression)) {
			return true;
		}
		return this._expression_wrappers.is_satisfies_expression(wrapper_expression);
	}

	/** Responsibilities: _assertion member parent classification_. **/
	private member_chain_parent(member_expression: ts.Expression): boolean {
		if (member_expression.parent === undefined) {
			return false;
		}
		if (this._expression_shape.is_property_access(member_expression.parent)) {
			return member_expression.parent.expression === member_expression;
		}
		if (this._expression_shape.is_element_access(member_expression.parent)) {
			return member_expression.parent.expression === member_expression;
		}
		return false;
	}

	/** Responsibilities: _assertion call parent classification_. **/
	private call_chain_parent(call_expression: ts.Expression): boolean {
		if (call_expression.parent === undefined) {
			return false;
		}
		if (!this._expression_shape.is_call_expression(call_expression.parent)) {
			return false;
		}
		return call_expression.parent.expression === call_expression;
	}

	/** Responsibilities: _Jest assertion chain collection_. **/
	private append_chain(assertions: ts.CallExpression[], expect_call: ts.CallExpression): boolean {
		const current = this.assertion_parent(expect_call);
		if (!this.call_chain_parent(current)) {
			return false;
		}
		const parent = current.parent;
		if (parent === undefined) {
			return false;
		}
		if (!this._expression_shape.is_call_expression(parent)) {
			return false;
		}
		assertions.push(parent);
		return true;
	}

	/** Responsibilities: _Jest assertion chain initialization_. **/
	public constructor(
		expect_aliases: TypeScriptExpressionAliasesContract,
		ast_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._expect_aliases = expect_aliases;
		this._expression_shape = ast_adapters.shape;
		this._expression_wrappers = ast_adapters.wrappers;
	}

	/** Responsibilities: _expect expression unwrapping_. **/
	public unwrapped_expression(candidate: ts.Expression): ts.Expression {
		let current = candidate;
		let wrapped = this.wrapped_expression(current);
		while (wrapped !== current) {
			current = wrapped;
			wrapped = this.wrapped_expression(current);
		}
		return current;
	}

	/** Responsibilities: _supported expect assertion collection_. **/
	public append_assertion(assertions: ts.CallExpression[], candidate: ts.Node): boolean {
		if (!this._expression_shape.is_call_expression(candidate)) {
			return false;
		}
		const expect_expression = this.unwrapped_expression(candidate.expression);
		if (!this._expression_shape.is_identifier(expect_expression)) {
			return false;
		}
		if (!this._expect_aliases.receiver({ expression: expect_expression, node: candidate })) {
			return false;
		}
		return this.append_chain(assertions, candidate);
	}
}
