import type {
	TestCallbackContext,
	TestFixtureCallbackUsageContract,
	TestFixtureCallbackUsageOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _TestFixture request callbacks_, _lint-call classification_. **/
export class TestFixtureCallbackUsage implements TestFixtureCallbackUsageContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _fixture_imports: ReadonlySet<string>;
	private readonly _context: TestCallbackContext;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _TestFixture instance lookup_. **/
	private fixture_instance(instance_name: string): boolean {
		let found = false;
		const visit = (candidate: ts.Node): void => {
			if (found) {
				return;
			}
			if (this._member_declarations.is_variable_declaration(candidate)) {
				if (this.fixture_declaration(candidate, instance_name)) {
					found = true;
					return;
				}
			}
			this._traversal.for_each_child(candidate, visit);
		};
		visit(this._source_file);
		return found;
	}

	/** Responsibilities: _TestFixture declaration matching_. **/
	private fixture_declaration(variable: ts.VariableDeclaration, instance_name: string): boolean {
		if (!this._expression_shape.is_identifier(variable.name)) {
			return false;
		}
		if (variable.name.text !== instance_name) {
			return false;
		}
		const initializer = variable.initializer;
		if (initializer === undefined || !this._expression_shape.is_new_expression(initializer)) {
			return false;
		}
		const constructor_name = initializer.expression;
		if (!this._expression_shape.is_identifier(constructor_name)) {
			return false;
		}
		const fixture_is_imported = this._fixture_imports.has(constructor_name.text);
		return fixture_is_imported && this.enclosing_function(variable) === this._context.callback;
	}

	/** Responsibilities: _nearest function boundary_. **/
	private enclosing_function(syntax_node: ts.Node): ts.FunctionLikeDeclaration {
		let current = syntax_node;
		while (true) {
			if (this._callable_declarations.is_function_like(current)) {
				const executable = this._callable_declarations.executable_function_like(current);
				const declaration = executable.evaluate(
					() => undefined,
					(function_declaration) => function_declaration,
				);
				if (declaration !== undefined) {
					return declaration;
				}
			}
			if (current.parent === undefined) {
				throw new Error("Expected a function-scoped Jest test node.");
			}
			current = current.parent;
		}
	}

	/** Responsibilities: _inline map callback classification_. **/
	private map_callback(candidate_callback: ts.FunctionLikeDeclaration): boolean {
		const parent = candidate_callback.parent;
		if (!this._expression_shape.is_call_expression(parent)) {
			return false;
		}
		if (!this._expression_shape.is_property_access(parent.expression)) {
			return false;
		}
		if (parent.expression.name.text !== "map") {
			return false;
		}
		return parent.arguments.some((argument) => argument === candidate_callback);
	}

	/** Responsibilities: _request callback path validation_. **/
	private callback_path(request: ts.CallExpression, request_callback: ts.FunctionLikeDeclaration): boolean {
		let current = request_callback;
		while (current !== this._context.callback) {
			const parent_call = current.parent;
			if (current !== request_callback) {
				if (!this.map_callback(current)) {
					return false;
				}
			}
			if (current === request_callback && parent_call !== request) {
				return false;
			}
			if (!this._expression_shape.is_call_expression(parent_call)) {
				return false;
			}
			current = this.enclosing_function(parent_call);
		}
		return true;
	}

	/** Responsibilities: _configuration callback parameter matching_. **/
	private first_parameter_matches(
		request_function: ts.FunctionLikeDeclaration,
		config_receiver: ts.Identifier,
	): boolean {
		for (const parameter of request_function.parameters) {
			if (!this._expression_shape.is_identifier(parameter.name)) {
				return false;
			}
			return parameter.name.text === config_receiver.text;
		}
		return false;
	}

	/** Responsibilities: _TestFixture callback classification setup_. **/
	public constructor(options: TestFixtureCallbackUsageOptions) {
		this._source_file = options.source_file;
		this._fixture_imports = options.fixture_imports;
		this._context = options.context;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._member_declarations = options.ast_adapters.declarations.members;
		this._callable_declarations = options.ast_adapters.declarations.callables;
		this._traversal = options.ast_adapters.traversal;
	}

	/** Responsibilities: _TestFixture request recognition_. **/
	public fixture_request(request: ts.CallExpression): boolean {
		if (!this._expression_shape.is_property_access(request.expression)) {
			return false;
		}
		const method_name = request.expression.name.text;
		if (method_name !== "with_lint_request" && method_name !== "with_shared_lint_request") {
			return false;
		}
		const receiver = request.expression.expression;
		if (!this._expression_shape.is_identifier(receiver)) {
			return false;
		}
		return this.fixture_instance(receiver.text);
	}

	/** Responsibilities: _request callback validation_. **/
	public request_callback(callback_function: ts.FunctionLikeDeclaration): boolean {
		const parent = callback_function.parent;
		if (!this._expression_shape.is_call_expression(parent)) {
			return false;
		}
		if (parent.arguments[2] !== callback_function) {
			return false;
		}
		if (!this.fixture_request(parent)) {
			return false;
		}
		return this.callback_path(parent, callback_function);
	}

	/** Responsibilities: _configuration lint call validation_. **/
	public lint_call(expression: ts.CallExpression): boolean {
		if (!this._expression_shape.is_property_access(expression.expression)) {
			return false;
		}
		if (expression.expression.name.text !== "lint_report") {
			return false;
		}
		const receiver = expression.expression.expression;
		if (!this._expression_shape.is_identifier(receiver)) {
			return false;
		}
		const request_function = this.enclosing_function(expression);
		if (!this.request_callback(request_function)) {
			return false;
		}
		return this.first_parameter_matches(request_function, receiver);
	}
}
