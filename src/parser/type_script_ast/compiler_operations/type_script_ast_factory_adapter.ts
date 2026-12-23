import type { TypeScriptAstFactoryAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _AST node construction_, _AST node mutation_. **/
export class TypeScriptAstFactoryAdapter implements TypeScriptAstFactoryAdapterProtocol {
	/** Responsibilities: _identifier construction_. **/
	public identifier(identifier_name: string): ts.Identifier {
		return ts.factory.createIdentifier(identifier_name);
	}

	/** Responsibilities: _object literal construction_. **/
	public object_literal(properties: readonly ts.ObjectLiteralElementLike[]): ts.ObjectLiteralExpression {
		return ts.factory.createObjectLiteralExpression(properties);
	}

	/** Responsibilities: _property assignment construction_. **/
	public property_assignment(property_name: string, initializer: ts.Expression): ts.PropertyAssignment {
		return ts.factory.createPropertyAssignment(property_name, initializer);
	}

	/** Responsibilities: _property access update_. **/
	public update_property_access(
		access_node: ts.PropertyAccessExpression,
		updated_name: string,
	): ts.PropertyAccessExpression {
		return ts.factory.updatePropertyAccessExpression(
			access_node,
			access_node.expression,
			ts.factory.createIdentifier(updated_name),
		);
	}

	/** Responsibilities: _property access construction_. **/
	public property_access_expression(
		target_expression: ts.Expression,
		member_name: string,
	): ts.PropertyAccessExpression {
		return ts.factory.createPropertyAccessExpression(target_expression, member_name);
	}

	/** Responsibilities: _call expression construction_. **/
	public call_expression(expression: ts.Expression, args: readonly ts.Expression[]): ts.CallExpression {
		return ts.factory.createCallExpression(expression, undefined, args);
	}

	/** Responsibilities: _string literal construction_. **/
	public string_literal(literal_text: string): ts.StringLiteral {
		return ts.factory.createStringLiteral(literal_text);
	}
}
