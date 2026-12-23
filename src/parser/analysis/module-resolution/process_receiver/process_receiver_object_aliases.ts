import { GLOBAL_THIS_NAME } from "src/constants";
import type { ProcessObjectLookupContract } from "src/parser/analysis/module-resolution/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { CallableProcessReceiver } from "src/type_script_create_require_import_collector_types";
import type {
	GlobalProcessObjectQuery,
	ProcessElementPropertyQuery,
	ProcessElementQuery,
	ProcessPropertyQuery,
} from "src/type_script_create_require_import_collector_types";
import type { LoaderBindings } from "src/worker_types";
import type ts from "typescript";

/** Responsibilities: _global process aliases_, _property process aliases_. **/
export class ProcessReceiverObjectAliases {
	private readonly _bindings: LoaderBindings;
	private readonly _objects: ProcessObjectLookupContract;
	private readonly _recognizes_process_receiver: CallableProcessReceiver;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _global process object lookup_. **/
	private global_process_object(query: GlobalProcessObjectQuery): boolean {
		if (!this._expression_shape.is_identifier(query.expression)) {
			return false;
		}
		const global_name = query.expression.text;
		if (global_name === GLOBAL_THIS_NAME) {
			return true;
		}
		return this._bindings.global_objects.has(global_name);
	}

	/** Responsibilities: _process element aliases_. **/
	private process_element_property(query: ProcessElementPropertyQuery): boolean {
		const key = this.index_key(query.index_expression);
		const property = this._objects.object_property({
			expression: query.expression.expression,
			property_name: key,
			call: query.call,
			visited: query.visited,
		});
		return property.visit(
			() => false,
			(expression) => this._recognizes_process_receiver({ expression, call: query.call, visited: query.visited }),
			() => false,
		);
	}

	/** Responsibilities: _property index classification_. **/
	private index_key(expression: ts.Expression): string {
		if (this._expression_literals.is_string_literal(expression)) {
			return expression.text;
		}
		if (this._expression_literals.is_numeric_literal(expression)) {
			return expression.text;
		}
		return "";
	}

	/** Responsibilities: _process property alias classification_. **/
	private property_alias(query: ProcessPropertyQuery): boolean {
		const property = this._objects.object_property({
			expression: query.expression.expression,
			property_name: query.expression.name.text,
			call: query.call,
			visited: query.visited,
		});
		return property.visit(
			() => false,
			(expression) =>
				this._recognizes_process_receiver({
					expression,
					call: query.call,
					visited: query.visited,
				}),
			() => false,
		);
	}

	/** Responsibilities: _process alias initialization_. **/
	public constructor(
		bindings: LoaderBindings,
		objects: ProcessObjectLookupContract,
		recognizes_process_receiver: CallableProcessReceiver,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._bindings = bindings;
		this._objects = objects;
		this._recognizes_process_receiver = recognizes_process_receiver;
		this._expression_shape = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _process property alias classification_. **/
	public property(query: ProcessPropertyQuery): boolean {
		const process_property = query.expression.name.text === "process";
		const global_process_receiver = this.global_process_object({ expression: query.expression.expression });
		if (process_property && global_process_receiver) {
			return true;
		}
		return this.property_alias(query);
	}

	/** Responsibilities: _process element alias classification_. **/
	public element(query: ProcessElementQuery): boolean {
		const index_expression = query.expression.argumentExpression;
		if (index_expression === undefined) {
			return false;
		}
		if (!this._expression_literals.is_string_literal(index_expression)) {
			return this.process_element_property({ ...query, index_expression });
		}
		if (index_expression.text === "process") {
			if (this.global_process_object({ expression: query.expression.expression })) {
				return true;
			}
		}
		return this.process_element_property({ ...query, index_expression });
	}
}
