import type { ConstructorExpressionRulesAdapterProtocol } from "src/parser/analysis/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _constructor expression policy_, _field initializer policy_. **/
export class ConstructorExpressionRules implements ConstructorExpressionRulesAdapterProtocol {
	private readonly _basic_expression_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _literal_expression_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;
	private readonly _expression_results: WeakMap<ts.Expression, boolean>;

	/** Responsibilities: _constructor call classification_. **/
	private constructor_call_allowed(expression: ts.CallExpression): boolean {
		if (this._expression_shape.is_identifier(expression.expression)) {
			return true;
		}
		if (expression.expression.kind === ts.SyntaxKind.SuperKeyword) {
			return true;
		}
		if (!this._expression_shape.is_property_access(expression.expression)) {
			return false;
		}
		return expression.expression.expression.kind !== ts.SyntaxKind.ThisKeyword;
	}

	/** Responsibilities: _constructor assignment policy_. **/
	private constructor_assignment_allowed(expression: ts.BinaryExpression): boolean {
		if (expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			if (!this.expression_allowed(expression.left)) {
				return false;
			}
			return this.expression_allowed(expression.right);
		}
		const left = expression.left;
		const member_access =
			this._expression_shape.is_property_access(left) || this._expression_shape.is_element_access(left);
		if (!member_access) {
			return true;
		}
		return this.expression_allowed(expression.right);
	}

	/** Responsibilities: _constructor expression classification_. **/
	private evaluate_expression(expression: ts.Expression): boolean {
		if (this._basic_expression_kinds.has(expression.kind)) {
			return true;
		}
		if (this._expression_shape.is_call_expression(expression)) {
			return this.constructor_call_allowed(expression);
		}
		if (this._expression_shape.is_binary_expression(expression)) {
			return this.constructor_assignment_allowed(expression);
		}
		return true;
	}

	/** Responsibilities: _initializer wrapper removal_. **/
	private unwrap_initializer(initializer: ts.Expression): ts.Expression {
		if (this._expression_wrappers.is_parenthesized_expression(initializer)) {
			return initializer.expression;
		}
		if (this._expression_wrappers.is_as_expression(initializer)) {
			return initializer.expression;
		}
		if (this._expression_wrappers.is_type_assertion(initializer)) {
			return initializer.expression;
		}
		if (this._expression_wrappers.is_satisfies_expression(initializer)) {
			return initializer.expression;
		}
		return initializer;
	}

	/** Responsibilities: _literal initializer classification_. **/
	private literal_initializer(candidate: ts.Expression): boolean {
		const string_like = this._expression_literals.string_like({ node: candidate });
		if (
			string_like.map(
				() => true,
				() => false,
			)
		) {
			return true;
		}
		if (candidate.kind === ts.SyntaxKind.NumericLiteral) {
			return true;
		}
		return this._literal_expression_kinds.has(candidate.kind);
	}

	/** Responsibilities: _signed numeric classification_. **/
	private signed_numeric_initializer(prefix: ts.PrefixUnaryExpression): boolean {
		if (prefix.operator !== ts.SyntaxKind.MinusToken && prefix.operator !== ts.SyntaxKind.PlusToken) {
			return false;
		}
		return prefix.operand.kind === ts.SyntaxKind.NumericLiteral;
	}

	/** Responsibilities: _simple initializer classification_. **/
	private simple_initializer(initializer: ts.Expression): boolean {
		if (this.literal_initializer(initializer)) {
			return true;
		}
		if (!this._expression_wrappers.is_prefix_unary(initializer)) {
			return false;
		}
		return this.signed_numeric_initializer(initializer);
	}

	/** Responsibilities: _constructor expression policy initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_wrappers = ast_adapters.expressions.wrappers;
		this._basic_expression_kinds = new Set([
			ts.SyntaxKind.Identifier,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.NewExpression,
		]);
		this._literal_expression_kinds = new Set([
			ts.SyntaxKind.TrueKeyword,
			ts.SyntaxKind.FalseKeyword,
			ts.SyntaxKind.NullKeyword,
		]);
		this._expression_results = new WeakMap<ts.Expression, boolean>();
	}

	/** Responsibilities: _constructor expression policy_. **/
	public expression_allowed(expression: ts.Expression): boolean {
		const cached = this._expression_results.get(expression);
		if (cached !== undefined) {
			return cached;
		}
		const result = this.evaluate_expression(expression);
		this._expression_results.set(expression, result);
		return result;
	}

	/** Responsibilities: _field initializer policy_. **/
	public field_initializer_allowed(node: ts.PropertyDeclaration): boolean {
		let initializer = node.initializer;
		if (initializer === undefined) {
			return true;
		}
		while (true) {
			const unwrapped = this.unwrap_initializer(initializer);
			if (unwrapped === initializer) {
				break;
			}
			initializer = unwrapped;
		}
		return this.simple_initializer(initializer);
	}
}
