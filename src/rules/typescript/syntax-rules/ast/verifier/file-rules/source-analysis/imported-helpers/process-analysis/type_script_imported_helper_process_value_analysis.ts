import { UNDEFINED_TYPE_NAME } from "src/constants";
import type { GlobalProcessValueLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/type_script_global_process_argument_analysis_types";
import type {
	ProcessEmptyIdentifierQuery,
	ProcessEmptyValueQuery,
	ProcessPropertyKeyQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_process_value_types";
import type { ProcessValueAnalysisHostContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _process property-key analysis_, _known empty-value classification_. **/
export class TypeScriptImportedHelperProcessValueAnalysis implements GlobalProcessValueLookup {
	private readonly _host: ProcessValueAnalysisHostContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _property key alias traversal_. **/
	private resolve_property_key(query: ProcessPropertyKeyQuery): ProcessAnalysisResultContract<string> {
		const expression = this.unwrap(query.expression);
		if (expression !== query.expression) {
			return this.resolve_property_key({ ...query, expression });
		}
		return this._typescript.syntax.string_literal(expression).visit(
			(literal) => new FoundProcessAnalysisResult(literal.text),
			() =>
				this._typescript.syntax.numeric_literal(expression).visit(
					(literal) => new FoundProcessAnalysisResult(literal.text),
					() =>
						this._typescript.syntax.identifier(expression).visit(
							(identifier) => {
								if (query.visited.has(identifier.text)) {
									return new MissingProcessAnalysisResult();
								}
								return this.resolve_property_alias(identifier, query);
							},
							() => new MissingProcessAnalysisResult(),
						),
				),
		);
	}

	/** Responsibilities: _property key alias traversal_. **/
	private resolve_property_alias(
		identifier: ts.Identifier,
		query: ProcessPropertyKeyQuery,
	): ProcessAnalysisResultContract<string> {
		const initializer = this._host.variable_initializer(identifier.text, query.location, query.visited);
		return initializer.visit(
			() => new MissingProcessAnalysisResult(),
			(value) => {
				const visited = new Set([...query.visited, identifier.text]);
				return this.resolve_property_key({ ...query, expression: value, visited });
			},
		);
	}

	/** Responsibilities: _transparent expression unwrapping_. **/
	private unwrap(candidate: ts.Expression): ts.Expression {
		const expression = candidate;
		if (this._expressions.wrappers.is_parenthesized_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_as_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_satisfies_expression(expression)) {
			return expression.expression;
		}
		if (this._expressions.wrappers.is_non_null(expression)) {
			return expression.expression;
		}
		return expression;
	}

	/** Responsibilities: _zero numeric literal classification_. **/
	private zero_numeric_literal(numeric_expression: ts.Expression): boolean {
		return this._typescript.syntax.numeric_literal(numeric_expression).visit(
			(literal) => Number(literal.text.replaceAll("_", "")) === 0,
			() =>
				this._typescript.syntax.big_int_literal(numeric_expression).visit(
					(literal) => {
						const integer_text = literal.text.replaceAll("_", "").slice(0, -1);
						return BigInt(integer_text) === 0n;
					},
					() => {
						if (!this._expressions.wrappers.is_prefix_unary(numeric_expression)) {
							return false;
						}
						const has_sign =
							numeric_expression.operator === ts.SyntaxKind.MinusToken ||
							numeric_expression.operator === ts.SyntaxKind.PlusToken;
						return has_sign && this.zero_numeric_literal(numeric_expression.operand);
					},
				),
		);
	}

	/** Responsibilities: _nullish literal detection_. **/
	private nullish_literal(expression: ts.Expression): boolean {
		const null_literal = expression.kind === ts.SyntaxKind.NullKeyword;
		const void_expression = expression.kind === ts.SyntaxKind.VoidExpression;
		return null_literal || void_expression;
	}

	/** Responsibilities: _empty text literal detection_. **/
	private empty_text_literal(expression: ts.Expression): boolean {
		return this._typescript.syntax.string_literal(expression).visit(
			(literal) => literal.text.length === 0,
			() =>
				this._typescript.syntax.plain_template_literal(expression).visit(
					(literal) => literal.text.length === 0,
					() => false,
				),
		);
	}

	/** Responsibilities: _empty literal classification_. **/
	private empty_literal(query: ProcessEmptyValueQuery): boolean {
		const empty_expression = query.expression;
		if (this.nullish_literal(empty_expression)) {
			return true;
		}
		if (query.nullish_only) {
			return false;
		}
		if (empty_expression.kind === ts.SyntaxKind.FalseKeyword) {
			return true;
		}
		if (this.empty_text_literal(empty_expression)) {
			return true;
		}
		return this.zero_numeric_literal(empty_expression);
	}

	/** Responsibilities: _empty identifier aliases_. **/
	private resolve_empty_identifier(query: ProcessEmptyIdentifierQuery): boolean {
		const identifier = query.identifier;
		if (identifier.text === UNDEFINED_TYPE_NAME) {
			return true;
		}
		if (query.visited.has(identifier.text)) {
			return false;
		}
		const initializer = this._host.variable_initializer(identifier.text, query.location, query.visited);
		return initializer.visit(
			() => false,
			(value) => {
				const next_visited = new Set(query.visited);
				next_visited.add(identifier.text);
				return this.resolve_empty_value({
					expression: value,
					location: query.location,
					nullish_only: query.nullish_only,
					visited: next_visited,
				});
			},
		);
	}

	/** Responsibilities: _known empty value resolution_. **/
	private resolve_empty_value(query: ProcessEmptyValueQuery): boolean {
		const expression = this.unwrap(query.expression);
		if (this.empty_literal({ ...query, expression })) {
			return true;
		}
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) =>
				this.resolve_empty_identifier({
					identifier,
					location: query.location,
					nullish_only: query.nullish_only,
					visited: query.visited,
				}),
			() => false,
		);
	}

	/** Responsibilities: _process value analysis setup_. **/
	public constructor(host: ProcessValueAnalysisHostContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._host = host;
		this._typescript = ast_adapters.typescript;
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _static property key analysis_. **/
	public property_key(property_expression: ts.Expression, location: ts.Node): ProcessAnalysisResultContract<string> {
		return this.resolve_property_key({ expression: property_expression, location, visited: new Set() });
	}

	/** Responsibilities: _known empty process values_. **/
	public known_empty_value(value_expression: ts.Expression, location: ts.Node, nullish_only: boolean): boolean {
		return this.resolve_empty_value({ expression: value_expression, location, nullish_only, visited: new Set() });
	}
}
