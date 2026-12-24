import type {
	CallableProcessPropertyKeyResolver,
	ProcessAnalysisResultContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _property name resolution_, _array property indexing_, _wrapper removal_. **/
export class TypeScriptImportedPropertySyntaxLookup {
	private readonly _property_key: CallableProcessPropertyKeyResolver;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _single wrapper decoding_. **/
	private unwrap_once(expression: ts.Expression): ts.Expression {
		return this._typescript.expression_shape.parenthesized_expression(expression).visit(
			(parenthesized) => parenthesized.expression,
			() =>
				this._typescript.expression_construction.as_expression(expression).visit(
					(asserted) => asserted.expression,
					() =>
						this._typescript.expression_construction.satisfies_expression(expression).visit(
							(satisfied) => satisfied.expression,
							() =>
								this._typescript.expression_shape.non_null_expression(expression).visit(
									(non_null) => non_null.expression,
									() => expression,
								),
						),
				),
		);
	}

	/** Responsibilities: _property syntax initialization_. **/
	public constructor(property_key: CallableProcessPropertyKeyResolver, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._property_key = property_key;
		this._typescript = ast_adapters.typescript;
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _property key decoding_. **/
	public property_name(name: ts.PropertyName, location: ts.Node): ProcessAnalysisResultContract<string> {
		return this._expressions.shape.is_computed_name(name).map(
			(computed_name) => this._property_key(computed_name.expression, location),
			() =>
				this._typescript.syntax.identifier(name).visit(
					(identifier) => new FoundProcessAnalysisResult(identifier.text),
					() =>
						this._typescript.syntax.string_literal(name).visit(
							(string_literal) => new FoundProcessAnalysisResult(string_literal.text),
							() =>
								this._typescript.syntax.numeric_literal(name).visit(
									(numeric_literal) => new FoundProcessAnalysisResult(numeric_literal.text),
									() => new MissingProcessAnalysisResult(),
								),
						),
				),
		);
	}

	/** Responsibilities: _array property indexing_. **/
	public array_property(
		expression: ts.ArrayLiteralExpression,
		property_name: string,
	): ProcessAnalysisResultContract<ts.Expression> {
		const index = Number(property_name);
		if (!Number.isInteger(index) || index < 0) {
			return new MissingProcessAnalysisResult();
		}
		const value = expression.elements[index];
		if (value === undefined) {
			return new MissingProcessAnalysisResult();
		}
		return this._typescript.expression_construction.expression(value).visit(
			(expression_value) => new FoundProcessAnalysisResult(expression_value),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _transparent wrapper removal_. **/
	public unwrap_expression(wrapped_expression: ts.Expression): ts.Expression {
		let current = wrapped_expression;
		while (true) {
			const next = this.unwrap_once(current);
			if (next === current) {
				return current;
			}
			current = next;
		}
	}
}
