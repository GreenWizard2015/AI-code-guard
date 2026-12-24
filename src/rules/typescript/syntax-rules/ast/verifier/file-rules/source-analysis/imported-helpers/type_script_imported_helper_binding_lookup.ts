import {
	GLOBAL_THIS_IDENTIFIER,
	PROCESS_GLOBAL_IDENTIFIER,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { TypeScriptImportedHelperScopeLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_scope_lookup";
import type {
	ImportedHelperLookupRequest,
	ImportedHelperPropertyRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import { TypeScriptImportedPropertySyntaxLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_property_syntax_lookup";
import type {
	CallableProcessPropertyKeyResolver,
	ProcessAnalysisResultContract,
	ProcessValueAnalysisHostContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstFactoryAdapterProtocol,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _imported property resolution_, _binding lookup_. **/
export class TypeScriptImportedHelperBindingLookup implements ProcessValueAnalysisHostContract {
	private readonly _property_syntax: TypeScriptImportedPropertySyntaxLookup;
	protected readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _factories: TypeScriptAstFactoryAdapterProtocol;

	/** Responsibilities: _identifier property lookup_. **/
	private identifier_property(
		identifier: ts.Identifier,
		identifier_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		if (this.is_process_global(identifier, identifier_request)) {
			const property = this._factories.property_access_expression(identifier, identifier_request.property_name);
			return new FoundProcessAnalysisResult(property);
		}
		if (identifier_request.visited.has(identifier.text)) {
			return new MissingProcessAnalysisResult();
		}
		return this.identifier_alias_value(identifier, identifier_request);
	}

	/** Responsibilities: _global process identifier_. **/
	private is_process_global(global_candidate: ts.Identifier, request: ImportedHelperPropertyRequest): boolean {
		const is_global_this = global_candidate.text === GLOBAL_THIS_IDENTIFIER;
		const is_process_name = request.property_name === PROCESS_GLOBAL_IDENTIFIER;
		return is_global_this && is_process_name;
	}

	/** Responsibilities: _identifier alias resolution_. **/
	private identifier_alias_value(
		alias_identifier: ts.Identifier,
		alias_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		const initializer = this.variable_initializer(alias_identifier.text, alias_request.location, alias_request.visited);
		return initializer.flat_map((value) => {
			const next_visited = new Set(alias_request.visited);
			next_visited.add(alias_identifier.text);
			return this.property_value(value, {
				property_name: alias_request.property_name,
				location: alias_request.location,
				visited: next_visited,
			});
		});
	}

	/** Responsibilities: _object property matching_. **/
	private assigned_property(
		property: ts.PropertyAssignment,
		assignment_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		const matches = this._property_syntax.property_name(property.name, assignment_request.location).visit(
			() => false,
			(value) => value === assignment_request.property_name,
		);
		if (matches) {
			return new FoundProcessAnalysisResult(property.initializer);
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _object member resolution_. **/
	private object_member_value(
		property: ts.ObjectLiteralElementLike,
		member_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		return this._typescript.expression_shape.property_assignment(property).visit(
			(assignment) => this.assigned_property(assignment, member_request),
			() =>
				this._typescript.expression_shape.shorthand_property_assignment(property).visit(
					(shorthand) => {
						if (shorthand.name.text === member_request.property_name) {
							return new FoundProcessAnalysisResult(shorthand.name);
						}
						return new MissingProcessAnalysisResult();
					},
					() =>
						this._typescript.expression_shape.spread_assignment(property).visit(
							(spread) => this.property_value(spread.expression, member_request),
							() => new MissingProcessAnalysisResult(),
						),
				),
		);
	}

	/** Responsibilities: _object literal property lookup_. **/
	private object_literal_property(
		expression: ts.ObjectLiteralExpression,
		literal_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		for (const property of expression.properties) {
			const member_value = this.object_member_value(property, literal_request);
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

	/** Responsibilities: _property value resolution_. **/
	private property_value(
		value_expression: ts.Expression,
		value_request: ImportedHelperPropertyRequest,
	): ProcessAnalysisResultContract<ts.Expression> {
		return this._typescript.syntax.identifier(value_expression).visit(
			(identifier) => this.identifier_property(identifier, value_request),
			() =>
				this._typescript.expression_shape.object_literal_expression(value_expression).visit(
					(object_literal) => this.object_literal_property(object_literal, value_request),
					() =>
						this._typescript.expression_construction.array_literal_expression(value_expression).visit(
							(array_literal) => this._property_syntax.array_property(array_literal, value_request.property_name),
							() => new MissingProcessAnalysisResult(),
						),
				),
		);
	}

	/** Responsibilities: _named import bindings_. **/
	private named_binding_names(bindings: ts.NamedImportBindings, names: Set<string>): void {
		this._typescript.module_import.namespace_import(bindings).visit(
			(namespace_import) => {
				names.add(namespace_import.name.text);
			},
			() =>
				this._typescript.module_import.named_imports(bindings).visit(
					(named_imports) => {
						for (const element of named_imports.elements) {
							names.add(element.name.text);
						}
					},
					() => undefined,
				),
		);
	}

	/** Responsibilities: _property lookup initialization_. **/
	public constructor(property_key: CallableProcessPropertyKeyResolver, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._property_syntax = new TypeScriptImportedPropertySyntaxLookup(property_key, ast_adapters);
		this._typescript = ast_adapters.typescript;
		this._ast_adapters = ast_adapters;
		this._factories = ast_adapters.compiler.factories;
	}

	/** Responsibilities: _object property lookup_. **/
	public object_property(
		candidate: ts.Expression,
		property_name: string,
		location: ts.Node,
		visited: ReadonlySet<string>,
	): ProcessAnalysisResultContract<ts.Expression> {
		const request: ImportedHelperPropertyRequest = { property_name, location, visited };
		const unwrapped_candidate = this._property_syntax.unwrap_expression(candidate);
		return this.property_value(unwrapped_candidate, request);
	}

	/** Responsibilities: _variable initializer lookup_. **/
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
		const request: ImportedHelperLookupRequest = { name, location: initializer_location, visited: visited_names };
		const scope_lookup = new TypeScriptImportedHelperScopeLookup(this, request, this._ast_adapters);
		return scope_lookup.initializer();
	}

	/** Responsibilities: _import clause names_. **/
	public import_binding_names(clause: ts.ImportClause): Set<string> {
		const names = new Set<string>();
		if (clause.name !== undefined) {
			names.add(clause.name.text);
		}
		if (clause.namedBindings !== undefined) {
			this.named_binding_names(clause.namedBindings, names);
		}
		return names;
	}
}
