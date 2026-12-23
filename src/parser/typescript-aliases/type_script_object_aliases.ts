import { TypeScriptObjectPropertyValueSearch } from "src/parser/typescript-aliases/type_script_object_property_value_search";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectPropertyValueSearchOptions } from "src/typescript_runtime_protocols";
import type { TypeScriptExpressionQuery } from "src/typescript_runtime_protocols";
import type { TypeScriptObjectPropertyValuesQuery } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _object alias tracking_, _property value resolution_. **/
export class TypeScriptObjectAliases {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _aliases: Map<string, ts.ObjectLiteralExpression>;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object alias declaration addition_. **/
	private append_value(name: string, initializer: ts.Expression): boolean {
		const value = this.value({ expression: initializer });
		return this._typescript.expression_shape.object_literal_expression(value).visit(
			(object) => {
				if (this._aliases.has(name)) {
					return false;
				}
				this._aliases.set(name, object);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _object variable addition_. **/
	private append_variable(node: ts.VariableDeclaration): boolean {
		const initializer = node.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(node.name).visit(
			(identifier) => this.append_value(identifier.text, initializer),
			() => false,
		);
	}

	/** Responsibilities: _object assignment addition_. **/
	private append_assignment(node: ts.BinaryExpression): boolean {
		if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return false;
		}
		return this._typescript.syntax.identifier(node.left).visit(
			(identifier) => this.append_value(identifier.text, node.right),
			() => false,
		);
	}

	/** Responsibilities: _object alias declaration addition_. **/
	private append(node: ts.Node): boolean {
		return this._typescript.member_declaration.variable_declaration(node).visit(
			(variable) => this.append_variable(variable),
			() =>
				this._typescript.expression_construction.binary_expression(node).visit(
					(assignment) => this.append_assignment(assignment),
					() => false,
				),
		);
	}

	/** Responsibilities: _object alias declaration eligibility_. **/
	private expression_candidate(candidate: ts.Expression): boolean {
		let current = candidate;
		let unwrapped = true;
		while (unwrapped) {
			unwrapped = this._typescript.expression_shape.parenthesized_expression(current).visit(
				(parenthesized) => {
					current = parenthesized.expression;
					return true;
				},
				() => false,
			);
		}
		return this._typescript.expression_shape.object_literal_expression(current).visit(
			() => true,
			() =>
				this._typescript.syntax.identifier(current).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _object alias declaration eligibility_. **/
	private alias_candidate(candidate: ts.Node): boolean {
		return this._typescript.member_declaration.variable_declaration(candidate).visit(
			(variable) => {
				if (variable.initializer === undefined) {
					return false;
				}
				return this.expression_candidate(variable.initializer);
			},
			() =>
				this._typescript.expression_construction.binary_expression(candidate).visit(
					(assignment) =>
						assignment.operatorToken.kind === ts.SyntaxKind.EqualsToken && this.expression_candidate(assignment.right),
					() => false,
				),
		);
	}

	/** Responsibilities: _parenthesized expression unwrapping_. **/
	private unparenthesized(candidate: ts.Expression): ts.Expression {
		let current = candidate;
		let unwrapped = true;
		while (unwrapped) {
			unwrapped = this._typescript.expression_shape.parenthesized_expression(current).visit(
				(parenthesized) => {
					current = parenthesized.expression;
					return true;
				},
				() => false,
			);
		}
		return current;
	}

	/** Responsibilities: _object alias chain resolution_. **/
	private resolved_alias(alias_source: ts.Expression): ts.Expression {
		let current = alias_source;
		const seen = new Set<string>();
		let resolved = true;
		while (resolved) {
			resolved = this._typescript.syntax.identifier(current).visit(
				(identifier) => {
					if (seen.has(identifier.text)) {
						return false;
					}
					const object_value = this._aliases.get(identifier.text);
					if (object_value === undefined) {
						return false;
					}
					seen.add(identifier.text);
					current = object_value;
					return true;
				},
				() => false,
			);
		}
		return current;
	}

	/** Responsibilities: _object aliases collection_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._aliases = new Map<string, ts.ObjectLiteralExpression>();
		this._declaration_index = declaration_index;
		this._expression_shape = expression_shape;
		this._typescript = typescript;
	}
	/** Responsibilities: _public operation_. **/
	public collect(scope: ts.Node): void {
		const candidates = this._declaration_index
			.declarations(scope)
			.filter((declaration) => this.alias_candidate(declaration));
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of candidates) {
				if (this.append(declaration)) {
					changed = true;
				}
			}
		}
	}

	/** Responsibilities: _object alias value resolution_. **/
	public value(query: TypeScriptExpressionQuery): ts.Expression {
		return this.resolved_alias(this.unparenthesized(query.expression));
	}

	/** Responsibilities: _object property values resolution_. **/
	public property_values(query: TypeScriptObjectPropertyValuesQuery): readonly ts.Expression[] {
		const object = this.value({ expression: query.expression });
		return this._typescript.expression_shape.object_literal_expression(object).visit(
			(object_literal) => {
				const options: TypeScriptObjectPropertyValueSearchOptions = {
					aliases: this,
					expression_names: this._expression_names,
					property_name: query.property_name,
					expression_shape: this._expression_shape,
				};
				const search = new TypeScriptObjectPropertyValueSearch(options);
				search.collect(object_literal);
				return search.values();
			},
			() => [],
		);
	}
}
