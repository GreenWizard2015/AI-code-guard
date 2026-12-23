import { TypeScriptStringAliasAssignmentHistory } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_string_alias_assignment_history";
import type {
	AssignmentLookupRequest,
	DeclarationLookupRequest,
	ExpressionValueRequest,
	IdentifierLookupRequest,
	ScopeLookupRequest,
	StatementLookupRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_string_literal_alias_resolution_types";
import type { TypeScriptStringAliasResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import {
	FoundCallbackValue,
	FoundCallbackValue as MissingCallbackValue,
} from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { CallbackValueStateContract } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _identifier binding lookup_, _string expression resolution_. **/
export class TypeScriptStringLiteralAliasResolution {
	private readonly _assignment_resolver: TypeScriptStringAliasAssignmentHistory;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _transparent expression wrappers_. **/
	private resolve_expression_wrappers(wrapped_expression: ts.Expression): ts.Expression {
		let current = wrapped_expression;
		while (true) {
			const next = this.unwrap_once(current);
			if (next === current) {
				return current;
			}
			current = next;
		}
	}

	/** Responsibilities: _type assertion wrappers_. **/
	private unwrap_type_wrapper(candidate: ts.Expression): ts.Expression {
		const asserted = this._typescript.expression_construction.as_expression(candidate).visit(
			(node) => node.expression,
			() => candidate,
		);
		if (asserted !== candidate) {
			return asserted;
		}
		return this._typescript.expression_construction.satisfies_expression(candidate).visit(
			(node) => node.expression,
			() => candidate,
		);
	}

	/** Responsibilities: _one transparent wrapper_. **/
	private unwrap_once(candidate: ts.Expression): ts.Expression {
		const parenthesized = this._typescript.expression_shape.parenthesized_expression(candidate).visit(
			(node) => node.expression,
			() => candidate,
		);
		if (parenthesized !== candidate) {
			return parenthesized;
		}
		const type_wrapper = this.unwrap_type_wrapper(candidate);
		if (type_wrapper !== candidate) {
			return type_wrapper;
		}
		return this._typescript.expression_shape.non_null_expression(candidate).visit(
			(node) => node.expression,
			() => candidate,
		);
	}

	/** Responsibilities: _nearest variable declaration_. **/
	private declaration_value(request: DeclarationLookupRequest): TypeScriptStringAliasResolution {
		const next_visited = new Set(request.visited);
		next_visited.add(request.name);
		if (request.declaration.initializer !== undefined) {
			return {
				found: true,
				value: this.resolve_expression({
					expression: request.declaration.initializer,
					expression_site: request.declaration,
					visited: next_visited,
				}),
			};
		}
		const lookup: AssignmentLookupRequest = {
			scope: this._assignment_resolver.scope_for_declaration(request.declaration),
			name: request.name,
			declaration: request.declaration,
			assignment_site: request.assignment_site,
			visited: next_visited,
		};
		const assigned = this._assignment_resolver.value_at_site(lookup);
		return { found: true, value: assigned.value };
	}

	/** Responsibilities: _matching statement declaration_. **/
	private statement_declaration(request: StatementLookupRequest): CallbackValueStateContract<ts.VariableDeclaration> {
		return this._typescript.member_declaration.variable_statement(request.statement).visit(
			(variable_statement) => {
				const declarations = variable_statement.declarationList.declarations;
				for (let index = declarations.length - 1; index >= 0; index -= 1) {
					const declaration = declarations[index];
					if (declaration === undefined) {
						continue;
					}
					const match = this._typescript.syntax.identifier(declaration.name).visit(
						(identifier) => {
							if (identifier.text === request.name) {
								return declaration;
							}
							return undefined;
						},
						() => undefined,
					);
					if (match !== undefined) {
						return new FoundCallbackValue<ts.VariableDeclaration>(match);
					}
				}
				return new MissingCallbackValue();
			},
			() => new MissingCallbackValue(),
		);
	}

	/** Responsibilities: _same-scope declaration lookup_. **/
	private statement_value(request: StatementLookupRequest): TypeScriptStringAliasResolution {
		return this.statement_declaration(request).visit(
			() => ({ found: false, value: "" }),
			(declaration) =>
				this.declaration_value({
					name: request.name,
					declaration,
					assignment_site: request.assignment_site,
					visited: request.visited,
				}),
		);
	}

	/** Responsibilities: _scope statement inventory_. **/
	private scope_statements(scope: ts.Node): readonly ts.Statement[] {
		return this._typescript.statement.block(scope).visit<readonly ts.Statement[]>(
			(block) => block.statements,
			() =>
				this._typescript.syntax.source_file(scope).visit<readonly ts.Statement[]>(
					(source) => source.statements,
					() => [],
				),
		);
	}

	/** Responsibilities: _lexical scope lookup_. **/
	private scope_value(request: ScopeLookupRequest): TypeScriptStringAliasResolution {
		const statements = this.scope_statements(request.scope);
		for (let index = statements.length - 1; index >= 0; index -= 1) {
			const statement = statements[index];
			if (statement === undefined) {
				continue;
			}
			const resolution = this.statement_value({
				statement,
				name: request.name,
				assignment_site: request.assignment_site,
				visited: request.visited,
			});
			if (resolution.found) {
				return resolution;
			}
		}
		return { found: false, value: "" };
	}

	/** Responsibilities: _identifier expression resolution_. **/
	private resolve_expression_identifier(request: ExpressionValueRequest, identifier_expression: ts.Expression): string {
		return this._typescript.syntax.identifier(identifier_expression).visit(
			(identifier) => {
				if (request.visited.has(identifier.text)) {
					return "";
				}
				const resolution = this.resolve_identifier({
					name: identifier.text,
					use_site: request.expression_site,
					visited: request.visited,
				});
				if (resolution.found) {
					return resolution.value;
				}
				return "";
			},
			() => "",
		);
	}

	/** Responsibilities: _scope string alias resolution_. **/
	private scope_resolution(request: IdentifierLookupRequest, scope: ts.Node): TypeScriptStringAliasResolution {
		const is_scope = this._typescript.statement.block(scope).visit(
			() => true,
			() =>
				this._typescript.syntax.source_file(scope).visit(
					() => true,
					() => false,
				),
		);
		if (!is_scope) {
			return { found: false, value: "" };
		}
		return this.scope_value({
			name: request.name,
			scope,
			assignment_site: request.use_site,
			visited: request.visited,
		});
	}

	/** Responsibilities: _alias resolver state_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._assignment_resolver = new TypeScriptStringAliasAssignmentHistory(source_file, this, typescript);
	}

	/** Responsibilities: _identifier binding lookup_. **/
	/** Responsibilities: _string expression resolution_. **/
	public resolve_expression(request: ExpressionValueRequest): string {
		const string_literal = this._typescript.syntax.string_literal(request.expression).visit(
			(literal) => literal.text,
			() => undefined,
		);
		if (string_literal !== undefined) {
			return string_literal;
		}
		const expression = this.resolve_expression_wrappers(request.expression);
		if (expression !== request.expression) {
			return this.resolve_expression({
				expression,
				expression_site: request.expression_site,
				visited: request.visited,
			});
		}
		return this.resolve_expression_identifier(request, expression);
	}

	/** Responsibilities: _identifier binding lookup_. **/
	public resolve_identifier(request: IdentifierLookupRequest): TypeScriptStringAliasResolution {
		let scope: ts.Node | undefined = request.use_site.parent;
		while (scope !== undefined) {
			const resolution = this.scope_resolution(request, scope);
			if (resolution.found) {
				return resolution;
			}
			const is_source_file = this._typescript.syntax.source_file(scope).visit(
				() => true,
				() => false,
			);
			if (is_source_file) {
				break;
			}
			scope = scope.parent;
		}
		return { found: false, value: "" };
	}
}
