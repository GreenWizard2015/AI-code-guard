import type { CallableJestExecutionConsumer } from "src/model_types";
import type { JestAsyncAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
	TypeScriptAstExpressionWrapperAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest execution region_, _callable boundary traversal_. **/
export class JestExecutionRegion {
	private readonly _root: ts.Node;
	private readonly _consumer: CallableJestExecutionConsumer;
	private readonly _adapters: JestAsyncAdapters;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_wrappers: TypeScriptAstExpressionWrapperAdapterProtocol;

	/** Responsibilities: _immediately invoked callable detection_. **/
	private immediately_invoked(node: ts.Node): boolean {
		const parent = node.parent;
		if (this._expression_shape.is_call_expression(parent)) {
			return parent.expression === node;
		}
		if (!this._expression_wrappers.is_parenthesized_expression(parent)) {
			return false;
		}
		const call = parent.parent;
		if (this._expression_shape.is_call_expression(call)) {
			return call.expression === parent;
		}
		return false;
	}

	/** Responsibilities: _execution region initialization_. **/
	public constructor(
		root: ts.Node,
		consumer: CallableJestExecutionConsumer,
		adapters: JestAsyncAdapters,
	) {
		this._root = root;
		this._consumer = consumer;
		this._adapters = adapters;
		this._callables = adapters.declarations.callables;
		this._expression_shape = adapters.expressions.shape;
		this._expression_wrappers = adapters.expressions.wrappers;
	}

	/** Responsibilities: _execution membership_. **/
	public active(node: ts.Node): boolean {
		if (node === this._root) {
			return true;
		}
		if (!this._callables.is_function_like(node)) {
			return true;
		}
		return this.immediately_invoked(node);
	}

	/** Responsibilities: _region traversal_. **/
	public visit(): void {
		const visit = (node: ts.Node): void => {
			if (!this.active(node)) {
				return;
			}
			this._consumer(node);
			this._adapters.traversal.for_each_child(node, visit);
		};
		visit(this._root);
	}
}
