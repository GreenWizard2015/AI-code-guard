import {
	TEST_CALLBACK_MISSING,
	TEST_CALLBACK_RESOLVED,
	TEST_CALLBACK_SHADOWED,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import { TypeScriptTestCallbackProperties } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_properties";
import { TypeScriptTestCallbackScopes } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_scopes";
import { TypeScriptTestCallbackSource } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_source";
import type {
	CallableTestCallbackStringAliasValue,
	CallableTestCallbackVisitor,
	TestCallbackBindingRequest,
	TestCallbackResolution,
	TestCallbackResolutionRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { CallbackValueStateContract } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest callback binding_, _lexical scope analysis_. **/
export class TypeScriptTestCallbackBinding {
	private readonly _source_file: ts.SourceFile;
	private readonly _callback_source: TypeScriptTestCallbackSource;
	private readonly _callback_scopes: TypeScriptTestCallbackScopes;
	private readonly _callback_properties: TypeScriptTestCallbackProperties;
	private readonly _string_alias_value: CallableTestCallbackStringAliasValue;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _named callback binding resolution_. **/
	private callback_binding(request: TestCallbackBindingRequest): TestCallbackResolution {
		const visit_key = `${request.name}:${request.location.getStart(this._source_file)}`;
		if (request.visited.has(visit_key)) {
			return TEST_CALLBACK_MISSING;
		}
		request.visited.add(visit_key);
		return this._callback_scopes.callback_binding(request.name, request.location, (declaration) => {
			return this._typescript.callable_declaration.function_declaration(declaration).visit((function_declaration) => {
					request.callbacks.push(function_declaration);
					return TEST_CALLBACK_RESOLVED;
				}, () =>
					this._typescript.member_declaration.variable_declaration(declaration).visit((variable_declaration) =>
							this._callback_source.callback_declaration({ ...request, declaration: variable_declaration }), () => TEST_CALLBACK_MISSING));
		});
	}

	/** Responsibilities: _callback expression wrapper resolution_. **/
	private callback_expression_wrapper(wrapper_context: TestCallbackResolutionRequest): TestCallbackResolution {
		const expression = wrapper_context.expression;
		return this._typescript.expression_shape.parenthesized_expression(expression).visit((parenthesized) =>
				this.expression({ ...wrapper_context, expression: parenthesized.expression }), () =>
				this._typescript.expression_construction.as_expression(expression).visit((assertion) => this.expression({ ...wrapper_context, expression: assertion.expression }), () =>
						this._typescript.expression_construction.satisfies_expression(expression).visit((satisfies) =>
								this.expression({ ...wrapper_context, expression: satisfies.expression }), () =>
								this._typescript.expression_shape.non_null_expression(expression).visit((non_null) =>
										this.expression({ ...wrapper_context, expression: non_null.expression }), () => TEST_CALLBACK_MISSING))));
	}

	/** Responsibilities: _inline callback expression collection_. **/
	private collect_inline_callback(request: TestCallbackResolutionRequest): boolean {
		return this._typescript.expression_construction.arrow_function(request.expression).visit((arrow_function) => {
				request.callbacks.push(arrow_function);
				return true;
			}, () =>
				this._typescript.callable_declaration.function_expression(request.expression).visit((function_expression) => {
						request.callbacks.push(function_expression);
						return true;
					}, () => false));
	}

	/** Responsibilities: _property assignment callback resolution_. **/
	private resolve_assignment_callback(
		assignment_context: TestCallbackResolutionRequest,
		assignment: ts.PropertyAssignment,
	): TestCallbackResolution {
		const callback = assignment.initializer;
		const inline_callback = this._typescript.expression_construction.arrow_function(callback).visit((arrow_function) => {
				assignment_context.callbacks.push(arrow_function);
				return true;
			}, () =>
				this._typescript.callable_declaration.function_expression(callback).visit((function_expression) => {
						assignment_context.callbacks.push(function_expression);
						return true;
					}, () => false));
		if (inline_callback) {
			return TEST_CALLBACK_RESOLVED;
		}
		this.expression({ ...assignment_context, expression: callback, location: assignment });
		if (assignment_context.callbacks.length > 0) {
			return TEST_CALLBACK_RESOLVED;
		}
		return TEST_CALLBACK_SHADOWED;
	}

	/** Responsibilities: _callback property result_. **/
	private callback_property_value(
		property_context: TestCallbackResolutionRequest,
		property_resolution: CallbackValueStateContract<ts.ObjectLiteralElementLike>,
	): TestCallbackResolution {
		return property_resolution.visit(
			() => TEST_CALLBACK_SHADOWED,
			(property) => this._typescript.callable_declaration.method_declaration(property).visit((method) => {
					property_context.callbacks.push(method);
					return TEST_CALLBACK_RESOLVED;
				}, () =>
					this._typescript.expression_shape.property_assignment(property).visit((assignment) => this.resolve_assignment_callback(property_context, assignment), () => TEST_CALLBACK_SHADOWED)),
		);
	}

	/** Responsibilities: _object callback property resolution_. **/
	private callback_property(property_context: TestCallbackResolutionRequest): TestCallbackResolution {
		return this._callback_properties
			.reference(property_context.expression)
			.map((reference) =>
				this.callback_property_value(
					property_context,
					this._callback_properties.resolve({ query: reference, use_site: property_context.location }),
				),
			)
			.visit(
				() => TEST_CALLBACK_MISSING,
				(resolution) => resolution,
			);
	}

	/** Responsibilities: _callback property reference shape_. **/
	private is_member_reference(expression: ts.Expression): boolean {
		const is_property = this._typescript.expression_shape.property_access_expression(expression).visit(() => true, () => false);
		if (is_property) {
			return true;
		}
		return this._typescript.expression_construction.element_access_expression(expression).visit(() => true, () => false);
	}

	/** Responsibilities: _identifier callback binding resolution_. **/
	private bind_identifier(
		identifier: ts.Identifier,
		binding_context: TestCallbackResolutionRequest,
	): TestCallbackResolution {
		return this.callback_binding({
			name: identifier.text,
			location: binding_context.location,
			visited: binding_context.visited,
			callbacks: binding_context.callbacks,
		});
	}

	/** Responsibilities: _callback reference expression resolution_. **/
	private resolve_callback_reference(reference_request: TestCallbackResolutionRequest): TestCallbackResolution {
		const expression = reference_request.expression;
		return this._typescript.syntax.identifier(expression).visit((identifier) => this.bind_identifier(identifier, reference_request), () => {
				if (this.is_member_reference(expression)) {
					return this.callback_property(reference_request);
				}
				return this.callback_expression_wrapper(reference_request);
			});
	}

	/** Responsibilities: _callback binding initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		string_alias_value: CallableTestCallbackStringAliasValue,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._typescript = typescript;
		this._source_file = source_file;
		this._callback_scopes = new TypeScriptTestCallbackScopes(source_file, this._typescript);
		this._callback_source = new TypeScriptTestCallbackSource(
			source_file,
			this._callback_scopes,
			(expression_request) => this.expression(expression_request),
			this._typescript,
		);
		this._string_alias_value = string_alias_value;
		this._callback_properties = new TypeScriptTestCallbackProperties(
			{
				object_value: (owner, use_site) => {
					let object: ts.ObjectLiteralExpression | undefined;
					const found = this._callback_source.callback_object(owner, use_site, new Set(), (value) => {
						object = value;
					});
					if (!found || object === undefined) {
						return new MissingCallbackValue();
					}
					return new FoundCallbackValue<ts.ObjectLiteralExpression>(object);
				},
				resolve_key: this._string_alias_value,
			},
			this._typescript,
		);
	}

	/** Responsibilities: _callback expression resolution_. **/
	public expression(request: TestCallbackResolutionRequest): TestCallbackResolution {
		if (this.collect_inline_callback(request)) {
			return TEST_CALLBACK_RESOLVED;
		}
		return this.resolve_callback_reference(request);
	}

	/** Responsibilities: _Jest call callback resolution_. **/
	public visit_call_callback(call: ts.CallExpression, visit: CallableTestCallbackVisitor): TestCallbackResolution {
		const candidate = call.arguments.at(-1);
		if (candidate === undefined) {
			return TEST_CALLBACK_MISSING;
		}
		const callbacks: ts.FunctionLikeDeclaration[] = [];
		const result = this.expression({
			expression: candidate,
			location: call,
			visited: new Set<string>(),
			callbacks,
		});
		if (result !== TEST_CALLBACK_RESOLVED) {
			return result;
		}
		callbacks.forEach(visit);
		return result;
	}
}
