import {
	GLOBAL_THIS_IDENTIFIER,
	PROCESS_GLOBAL_IDENTIFIER,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import type ts from "typescript";

import { TypeScriptImportedHelperScopeLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_scope_lookup";
import type {
	ImportedHelperLookupRequest,
	ImportedHelperPropertyRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type {
	CallableProcessPropertyKeyResolver,
	ProcessAnalysisResultContract,
	ProcessValueAnalysisHostContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstCompilerDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _imported binding lookup_, _property value resolution_. **/
export class TypeScriptImportedHelperBindingLookup implements ProcessValueAnalysisHostContract {
	private readonly _property_key: CallableProcessPropertyKeyResolver;
	private readonly _property_requests: ImportedHelperPropertyRequest[];
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _compiler: TypeScriptAstCompilerDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _property name resolution_. **/
	private property_name(name: ts.PropertyName): ProcessAnalysisResultContract<string> {
		return this._expressions.shape.is_computed_name(name).map(
			(computed_name) => this._property_key(computed_name.expression, this.current_property_request().location),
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

	/** Responsibilities: _identifier property lookup_. **/
	private identifier_property(expression: ts.Identifier): ProcessAnalysisResultContract<ts.Expression> {
		const request = this.current_property_request();
		if (expression.text === GLOBAL_THIS_IDENTIFIER && request.property_name === PROCESS_GLOBAL_IDENTIFIER) {
			const property = this._compiler.factories.property_access_expression(
				expression,
				request.property_name,
			);
			return new FoundProcessAnalysisResult(property);
		}
		if (request.visited.has(expression.text)) {
			return new MissingProcessAnalysisResult();
		}
		const initializer = this.variable_initializer(expression.text, request.location, request.visited);
		return initializer.flat_map((value) => {
			const next_visited = new Set(request.visited);
			next_visited.add(expression.text);
			return this.object_property(value, request.property_name, request.location, next_visited);
		});
	}

	/** Responsibilities: _object property assignment match_. **/
	private assigned_property(property: ts.PropertyAssignment): ProcessAnalysisResultContract<ts.Expression> {
		const request = this.current_property_request();
		const key = this.property_name(property.name);
		const matches_property = key.visit(
			() => false,
			(value) => value === request.property_name,
		);
		if (!matches_property) {
			return new MissingProcessAnalysisResult();
		}
		return new FoundProcessAnalysisResult(property.initializer);
	}

	/** Responsibilities: _object member property lookup_. **/
	private object_member_value(property: ts.ObjectLiteralElementLike): ProcessAnalysisResultContract<ts.Expression> {
		const request = this.current_property_request();
		return this._typescript.expression_shape.property_assignment(property).visit((assignment) => this.assigned_property(assignment), () =>
				this._typescript.expression_shape.shorthand_property_assignment(property).visit((shorthand) => {
						if (shorthand.name.text === request.property_name) {
							return new FoundProcessAnalysisResult(shorthand.name);
						}
						return new MissingProcessAnalysisResult();
					}, () =>
						this._typescript.expression_shape.spread_assignment(property).visit((spread) =>
								this.object_property(
									spread.expression,
									request.property_name,
									request.location,
									request.visited,
								), () => new MissingProcessAnalysisResult())));
	}

	/** Responsibilities: _object literal property lookup_. **/
	private object_literal_property(
		expression: ts.ObjectLiteralExpression,
	): ProcessAnalysisResultContract<ts.Expression> {
		for (const property of expression.properties) {
			const member_value = this.object_member_value(property);
			const member_matched = member_value.visit(
				() => false,
				() => true,
			);
			if (member_matched) {
				return member_value;
			}
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _current property request_. **/
	private current_property_request(): ImportedHelperPropertyRequest {
		const request = this._property_requests.at(-1);
		if (request === undefined) {
			throw new Error("Property lookup request stack is empty");
		}
		return request;
	}

	/** Responsibilities: _array literal property lookup_. **/
	private array_literal_property(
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
		return this._typescript.expression_construction.expression(value).visit((expression_value) => new FoundProcessAnalysisResult(expression_value), () => new MissingProcessAnalysisResult());
	}

	/** Responsibilities: _object property value_. **/
	private property_value(value_expression: ts.Expression): ProcessAnalysisResultContract<ts.Expression> {
		return this._typescript.syntax.identifier(value_expression).visit((identifier) => this.identifier_property(identifier), () =>
				this._typescript.expression_shape.object_literal_expression(value_expression).visit((object_literal) => this.object_literal_property(object_literal), () =>
						this._typescript.expression_construction.array_literal_expression(value_expression).visit((array_literal) =>
								this.array_literal_property(array_literal, this.current_property_request().property_name), () => new MissingProcessAnalysisResult())));
	}

	/** Responsibilities: _property expression wrapper removal_. **/
	private next_transparent_expression(candidate: ts.Expression): ts.Expression {
		if (this._expressions.wrappers.is_parenthesized_expression(candidate)) { return candidate.expression; }
		if (this._expressions.wrappers.is_as_expression(candidate)) { return candidate.expression; }
		if (this._expressions.wrappers.is_satisfies_expression(candidate)) { return candidate.expression; }
		if (this._expressions.wrappers.is_non_null(candidate)) { return candidate.expression; }
		return candidate;
	}

	/** Responsibilities: _property expression wrapper removal_. **/
	private unwrapped_expression(wrapped_expression: ts.Expression): ts.Expression {
		let current = wrapped_expression;
		let unwrapped = this.next_transparent_expression(current);
		while (unwrapped !== current) {
			current = unwrapped;
			unwrapped = this.next_transparent_expression(current);
		}
		return current;
	}

	/** Responsibilities: _binding value lookup initialization_. **/
	public constructor(property_key: CallableProcessPropertyKeyResolver, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._property_key = property_key;
		this._property_requests = [];
		this._typescript = ast_adapters.typescript;
		this._expressions = ast_adapters.expressions;
		this._compiler = ast_adapters.compiler;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _object property binding resolution_. **/
	public object_property(
		property_candidate: ts.Expression,
		property_name: string,
		expression_location: ts.Node,
		visited: ReadonlySet<string>,
	): ProcessAnalysisResultContract<ts.Expression> {
		const property_expression = this.unwrapped_expression(property_candidate);
		const request: ImportedHelperPropertyRequest = { property_name, location: expression_location, visited };
		this._property_requests.push(request);
		try {
			return this.property_value(property_expression);
		} finally {
			this._property_requests.pop();
		}
	}

	/** Responsibilities: _import binding names_. **/
	public import_binding_names(clause: ts.ImportClause): Set<string> {
		const names = new Set<string>();
		if (clause.name !== undefined) {
			names.add(clause.name.text);
		}
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return names;
		}
		return this._typescript.module_import.namespace_import(bindings).visit((namespace_import) => {
				names.add(namespace_import.name.text);
				return names;
			}, () =>
				this._typescript.module_import.named_imports(bindings).visit((named_imports) => {
						for (const element of named_imports.elements) {
							names.add(element.name.text);
						}
						return names;
					}, () => names));
	}

	/** Responsibilities: _process alias initializer lookup_. **/
	public variable_initializer(
		name: string,
		initializer_location: ts.Node,
		visited: ReadonlySet<string>,
	): ProcessAnalysisResultContract<ts.Expression> {
		const visited_names = new Set(visited);
		if (visited_names.has(name)) {
			return new MissingProcessAnalysisResult();
		}
		visited_names.add(name);
		const request: ImportedHelperLookupRequest = {
			name,
			location: initializer_location,
			visited: visited_names,
		};
		const scope_lookup = new TypeScriptImportedHelperScopeLookup(this, request, this._ast_adapters);
		return scope_lookup.initializer();
	}
}
