import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleExpressionConstructionAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript expression construction_, _function construction_, _call construction_. **/
export class TypeScriptModuleExpressionConstructionAdapter
	implements TypeScriptModuleExpressionConstructionAdapterProtocol
{
	/** Responsibilities: _TypeScript expression construction operation_. **/
	public array_literal_expression(
		array_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayLiteralExpression> {
		if (ts.isArrayLiteralExpression(array_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ArrayLiteralExpression>([[true, array_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ArrayLiteralExpression>({
			matched_values: new Map<boolean, ts.ArrayLiteralExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public as_expression(assertion_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.AsExpression> {
		if (ts.isAsExpression(assertion_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.AsExpression>([[true, assertion_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.AsExpression>({ matched_values: new Map<boolean, ts.AsExpression>() });
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public arrow_function(arrow_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrowFunction> {
		if (ts.isArrowFunction(arrow_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ArrowFunction>([[true, arrow_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ArrowFunction>({ matched_values: new Map<boolean, ts.ArrowFunction>() });
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public binary_expression(binary_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.BinaryExpression> {
		if (ts.isBinaryExpression(binary_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.BinaryExpression>([[true, binary_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.BinaryExpression>({
			matched_values: new Map<boolean, ts.BinaryExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public call_expression(call_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.CallExpression> {
		if (ts.isCallExpression(call_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.CallExpression>([[true, call_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.CallExpression>({
			matched_values: new Map<boolean, ts.CallExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public conditional_expression(
		conditional_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ConditionalExpression> {
		if (ts.isConditionalExpression(conditional_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ConditionalExpression>([[true, conditional_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ConditionalExpression>({
			matched_values: new Map<boolean, ts.ConditionalExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public element_access_expression(
		element_access_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ElementAccessExpression> {
		if (ts.isElementAccessExpression(element_access_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ElementAccessExpression>([[true, element_access_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ElementAccessExpression>({
			matched_values: new Map<boolean, ts.ElementAccessExpression>(),
		});
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public expression(expression_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Expression> {
		if (ts.isExpression(expression_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.Expression>([[true, expression_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.Expression>({ matched_values: new Map<boolean, ts.Expression>() });
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public new_expression(new_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NewExpression> {
		if (ts.isNewExpression(new_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.NewExpression>([[true, new_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.NewExpression>({ matched_values: new Map<boolean, ts.NewExpression>() });
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public spread_element(spread_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.SpreadElement> {
		if (ts.isSpreadElement(spread_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.SpreadElement>([[true, spread_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SpreadElement>({ matched_values: new Map<boolean, ts.SpreadElement>() });
	}

	/** Responsibilities: _TypeScript expression construction operation_. **/
	public satisfies_expression(
		satisfies_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.SatisfiesExpression> {
		if (ts.isSatisfiesExpression(satisfies_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.SatisfiesExpression>([[true, satisfies_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.SatisfiesExpression>({
			matched_values: new Map<boolean, ts.SatisfiesExpression>(),
		});
	}
}
