import { TypeScriptStaticExpressionBindings } from "src/parser/typescript-aliases/callables/static-expression/type_script_static_expression_bindings";
import { TypeScriptStaticExpressionValueEvaluator } from "src/parser/typescript-aliases/callables/static-expression/type_script_static_expression_value_evaluator";
import type { TypeScriptStaticExpressionOperationsAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableMapValueAppender } from "src/runtime_types";
import type { StaticExpressionBindingsContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleCallableDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleMemberDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleSyntaxAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleMatchResultAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _static expression unwrapping_, _literal value coordination_. **/
export class TypeScriptStaticExpressionOperations implements TypeScriptStaticExpressionOperationsAdapterProtocol {
	private readonly _literal_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _ast_expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _members: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _callables: TypeScriptModuleCallableDeclarationAdapterProtocol;

	/** Responsibilities: _transparent expression wrapper removal_. **/
	private wrapped_expression(target_expression: ts.Expression): ts.Expression {
		const wrappers = this._ast_expression_adapters.wrappers;
		if (wrappers.is_parenthesized_expression(target_expression)) {
			return target_expression.expression;
		}
		if (wrappers.is_non_null(target_expression) || wrappers.is_as_expression(target_expression)) {
			return target_expression.expression;
		}
		if (wrappers.is_type_assertion(target_expression) || wrappers.is_satisfies_expression(target_expression)) {
			return target_expression.expression;
		}
		return target_expression;
	}

	/** Responsibilities: _static expression operation initialization_. **/
	public constructor(
		expression_names: ExpressionNamesContract,
		ast_expression_adapters: TypeScriptAstExpressionAdapterDependencies,
	) {
		this._literal_kinds = new Set([
			ts.SyntaxKind.StringLiteral,
			ts.SyntaxKind.NoSubstitutionTemplateLiteral,
			ts.SyntaxKind.NumericLiteral,
		]);
		this._expression_names = expression_names;
		this._ast_expression_adapters = ast_expression_adapters;
		this._syntax = ast_expression_adapters.typescript.syntax;
		this._members = ast_expression_adapters.typescript.member_declaration;
		this._expressions = ast_expression_adapters.typescript.expression_construction;
		this._callables = ast_expression_adapters.typescript.callable_declaration;
	}

	/** Responsibilities: _static expression binding composition_. **/
	public expression_bindings(
		append_value: CallableMapValueAppender,
		expression_aliases: TypeScriptExpressionAliasesContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
	): StaticExpressionBindingsContract {
		return new TypeScriptStaticExpressionBindings(
			append_value,
			this._expression_names,
			expression_aliases,
			declaration_index,
			this._ast_expression_adapters,
		);
	}

	/** Responsibilities: _static expression unwrapping_. **/
	public unwrapped(expression_to_unwrap: ts.Expression): ts.Expression {
		let current_expression = expression_to_unwrap;
		let wrapped_expression = this.wrapped_expression(current_expression);
		while (wrapped_expression !== current_expression) {
			current_expression = wrapped_expression;
			wrapped_expression = this.wrapped_expression(current_expression);
		}
		return current_expression;
	}

	/** Responsibilities: _static literal lookup_. **/
	public literal(values: ReadonlyMap<string, string>, source_expression: ts.Expression): string {
		const evaluator = new TypeScriptStaticExpressionValueEvaluator({
			values,
			operations: this,
			literal_kinds: this._literal_kinds,
			expression_names: this._expression_names,
			expression_adapters: this._ast_expression_adapters,
		});
		return evaluator.literal(source_expression);
	}

	/** Responsibilities: _static value insertion_. **/
	public append(values: Map<string, string>, name: string, initializer: ts.Expression): boolean {
		if (values.has(name)) {
			return false;
		}
		const evaluator = new TypeScriptStaticExpressionValueEvaluator({
			values,
			operations: this,
			literal_kinds: this._literal_kinds,
			expression_names: this._expression_names,
			expression_adapters: this._ast_expression_adapters,
		});
		const value = evaluator.value(initializer);
		if (value.length === 0) {
			return false;
		}
		values.set(name, value);
		return true;
	}

	/** Responsibilities: _identifier syntax classification_. **/
	public identifier(candidate_identifier: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.Identifier> {
		return this._syntax.identifier(candidate_identifier);
	}

	/** Responsibilities: _variable declaration syntax classification_. **/
	public variable_declaration(
		candidate_declaration: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableDeclaration> {
		return this._members.variable_declaration(candidate_declaration);
	}

	/** Responsibilities: _binary expression syntax classification_. **/
	public binary_expression(
		candidate_expression: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.BinaryExpression> {
		return this._expressions.binary_expression(candidate_expression);
	}

	/** Responsibilities: _callable syntax classification_. **/
	public function_like(
		candidate_callable: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.SignatureDeclaration> {
		return this._callables.function_like(candidate_callable);
	}
}
