import { GET_BUILTIN_MODULE_NAME } from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	BuiltinArgumentQuery,
	CallableProcessReceiver,
	ChainedBuiltinArgumentsQuery,
	ChainedBuiltinCallQuery,
	DirectBuiltinCallQuery,
} from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _Node builtin call forms_, _builtin specifier extraction_. **/
export class NodeBuiltinImportPolicy {
	private readonly _bindings: LoaderBindings;
	private readonly _recognizes_process_receiver: CallableProcessReceiver;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _module specifier arguments_. **/
	private string_argument(query: BuiltinArgumentQuery): string {
		for (const argument of query.arguments_list) {
			if (this._expression_literals.is_string_literal(argument)) {
				return argument.text;
			}
			return "";
		}
		return "";
	}

	/** Responsibilities: _direct builtin calls_. **/
	private direct_builtin_specifier(query: DirectBuiltinCallQuery): string {
		if (!this.recognizes_builtin_method(query)) {
			return "";
		}
		return this.string_argument({ arguments_list: query.call.arguments });
	}

	/** Responsibilities: _chained builtin calls_. **/
	private chained_builtin_specifier(query: ChainedBuiltinCallQuery): string {
		if (!this.call_method(query.expression.name.text)) {
			return "";
		}
		if (!this.recognizes_builtin_method({ call: query.call, expression: query.expression.expression })) {
			return "";
		}
		if (!this.chained_process(query.call)) {
			return "";
		}
		return this.chained_arguments({ call: query.call, method_name: query.expression.name.text });
	}

	/** Responsibilities: _chained process receiver recognition_. **/
	private chained_process(call: ts.CallExpression): boolean {
		const receiver_result = call.arguments.values().next();
		if (receiver_result.done) {
			return false;
		}
		return this._recognizes_process_receiver({
			expression: receiver_result.value,
			call,
			visited: new Set(),
		});
	}

	/** Responsibilities: _Function call method names_. **/
	private call_method(method_name: string): boolean {
		if (method_name === "call") {
			return true;
		}
		return method_name === "apply";
	}

	/** Responsibilities: _chained builtin arguments_. **/
	private chained_arguments(query: ChainedBuiltinArgumentsQuery): string {
		if (query.method_name === "call") {
			return this.string_argument({ arguments_list: query.call.arguments.slice(1) });
		}
		const values = query.call.arguments[1];
		if (values === undefined) {
			return "";
		}
		if (!this._expression_shape.is_array_literal(values)) {
			return "";
		}
		return this.string_argument({ arguments_list: values.elements });
	}

	/** Responsibilities: _builtin resolver initialization_. **/
	public constructor(
		bindings: LoaderBindings,
		recognizes_process_receiver: CallableProcessReceiver,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._bindings = bindings;
		this._recognizes_process_receiver = recognizes_process_receiver;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _builtin method receiver classification_. **/
	public recognizes_builtin_method(query: DirectBuiltinCallQuery): boolean {
		if (this._expression_shape.is_identifier(query.expression)) {
			return this._bindings.builtin_methods.has(query.expression.text);
		}
		if (!this._expression_shape.is_property_access(query.expression)) {
			return false;
		}
		if (query.expression.name.text !== GET_BUILTIN_MODULE_NAME) {
			return false;
		}
		return this._recognizes_process_receiver({
			expression: query.expression.expression,
			call: query.call,
			visited: new Set(),
		});
	}

	/** Responsibilities: _builtin import call classification_. **/
	public builtin_specifier(node: ts.Node): string {
		if (!this._expression_shape.is_call_expression(node)) {
			return "";
		}
		if (this._expression_shape.is_property_access(node.expression)) {
			return this.chained_builtin_specifier({ call: node, expression: node.expression });
		}
		return this.direct_builtin_specifier({ call: node, expression: node.expression });
	}
}

export { NodeBuiltinImportPolicy as TypeScriptNodeBuiltinImportResolver };
