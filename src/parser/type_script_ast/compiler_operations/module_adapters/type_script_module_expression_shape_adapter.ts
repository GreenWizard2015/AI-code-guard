import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleExpressionShapeAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _expression shape classification_, _property access classification_, _object literal classification_. **/
export class TypeScriptModuleExpressionShapeAdapter implements TypeScriptModuleExpressionShapeAdapterProtocol {
	/** Responsibilities: _TypeScript expression shape operation_. **/
	public expression_statement(
		statement_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ExpressionStatement> {
		if (ts.isExpressionStatement(statement_node)) {
			return new TypeScriptModuleMatchResult<ts.ExpressionStatement>({
				matched_values: new Map<boolean, ts.ExpressionStatement>([[true, statement_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ExpressionStatement>({
			matched_values: new Map<boolean, ts.ExpressionStatement>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public non_null_expression(
		expression_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.NonNullExpression> {
		if (ts.isNonNullExpression(expression_node)) {
			return new TypeScriptModuleMatchResult<ts.NonNullExpression>({
				matched_values: new Map<boolean, ts.NonNullExpression>([[true, expression_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.NonNullExpression>({
			matched_values: new Map<boolean, ts.NonNullExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public object_literal_expression(
		literal_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ObjectLiteralExpression> {
		if (ts.isObjectLiteralExpression(literal_node)) {
			return new TypeScriptModuleMatchResult<ts.ObjectLiteralExpression>({
				matched_values: new Map<boolean, ts.ObjectLiteralExpression>([[true, literal_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ObjectLiteralExpression>({
			matched_values: new Map<boolean, ts.ObjectLiteralExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public parenthesized_expression(
		parenthesized_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedExpression> {
		if (ts.isParenthesizedExpression(parenthesized_node)) {
			return new TypeScriptModuleMatchResult<ts.ParenthesizedExpression>({
				matched_values: new Map<boolean, ts.ParenthesizedExpression>([[true, parenthesized_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ParenthesizedExpression>({
			matched_values: new Map<boolean, ts.ParenthesizedExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public property_access_expression(
		access_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyAccessExpression> {
		if (ts.isPropertyAccessExpression(access_node)) {
			return new TypeScriptModuleMatchResult<ts.PropertyAccessExpression>({
				matched_values: new Map<boolean, ts.PropertyAccessExpression>([[true, access_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.PropertyAccessExpression>({
			matched_values: new Map<boolean, ts.PropertyAccessExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public property_assignment(
		assignment_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyAssignment> {
		if (ts.isPropertyAssignment(assignment_node)) {
			return new TypeScriptModuleMatchResult<ts.PropertyAssignment>({
				matched_values: new Map<boolean, ts.PropertyAssignment>([[true, assignment_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.PropertyAssignment>({
			matched_values: new Map<boolean, ts.PropertyAssignment>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public shorthand_property_assignment(
		shorthand_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ShorthandPropertyAssignment> {
		if (ts.isShorthandPropertyAssignment(shorthand_node)) {
			return new TypeScriptModuleMatchResult<ts.ShorthandPropertyAssignment>({
				matched_values: new Map<boolean, ts.ShorthandPropertyAssignment>([[true, shorthand_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ShorthandPropertyAssignment>({
			matched_values: new Map<boolean, ts.ShorthandPropertyAssignment>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public spread_assignment(spread_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SpreadAssignment> {
		if (ts.isSpreadAssignment(spread_node)) {
			return new TypeScriptModuleMatchResult<ts.SpreadAssignment>({
				matched_values: new Map<boolean, ts.SpreadAssignment>([[true, spread_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SpreadAssignment>({
			matched_values: new Map<boolean, ts.SpreadAssignment>(),
		});
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public type_assertion_expression(
		assertion_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAssertion> {
		if (ts.isTypeAssertionExpression(assertion_node)) {
			return new TypeScriptModuleMatchResult<ts.TypeAssertion>({
				matched_values: new Map<boolean, ts.TypeAssertion>([[true, assertion_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.TypeAssertion>({ matched_values: new Map<boolean, ts.TypeAssertion>() });
	}

	/** Responsibilities: _TypeScript expression shape operation_. **/
	public type_of_expression(type_of_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeOfExpression> {
		if (ts.isTypeOfExpression(type_of_node)) {
			return new TypeScriptModuleMatchResult<ts.TypeOfExpression>({
				matched_values: new Map<boolean, ts.TypeOfExpression>([[true, type_of_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.TypeOfExpression>({
			matched_values: new Map<boolean, ts.TypeOfExpression>(),
		});
	}
}
