import type {
	CallableIndexOperationHandler,
	StaticArrayBinaryIndexOperation,
} from "src/parser/typescript-aliases/callables/static-array/types";
import ts from "typescript";

/** Responsibilities: _static binary index evaluation_, _operator category routing_. **/
export class TypeScriptStaticArrayIndexOperation {
	private readonly _categories: ReadonlyMap<ts.SyntaxKind, number>;
	private readonly _handlers: ReadonlyMap<ts.SyntaxKind, CallableIndexOperationHandler>;

	/** Responsibilities: _index operation initialization_. **/
	public constructor(categories: ReadonlyMap<ts.SyntaxKind, number>) {
		this._categories = categories;
		this._handlers = new Map<ts.SyntaxKind, CallableIndexOperationHandler>([
			[ts.SyntaxKind.PlusToken, (operation) => operation.left + operation.right],
			[ts.SyntaxKind.MinusToken, (operation) => operation.left - operation.right],
			[ts.SyntaxKind.AsteriskToken, (operation) => operation.left * operation.right],
			[ts.SyntaxKind.SlashToken, (operation) => operation.left / operation.right],
			[ts.SyntaxKind.PercentToken, (operation) => operation.left % operation.right],
			[ts.SyntaxKind.BarToken, (operation) => operation.left | operation.right],
			[ts.SyntaxKind.AmpersandToken, (operation) => operation.left & operation.right],
			[ts.SyntaxKind.CaretToken, (operation) => operation.left ^ operation.right],
			[ts.SyntaxKind.LessThanLessThanToken, (operation) => operation.left << operation.right],
			[ts.SyntaxKind.GreaterThanGreaterThanToken, (operation) => operation.left >> operation.right],
			[ts.SyntaxKind.GreaterThanGreaterThanGreaterThanToken, (operation) => operation.left >>> operation.right],
			[ts.SyntaxKind.AmpersandAmpersandToken, (operation) => operation.left && operation.right],
			[ts.SyntaxKind.BarBarToken, (operation) => operation.left || operation.right],
			[ts.SyntaxKind.QuestionQuestionToken, (operation) => operation.left ?? operation.right],
		]);
	}

	/** Responsibilities: _supported index operation check_. **/
	public supports(operation: StaticArrayBinaryIndexOperation): boolean {
		const category = this._categories.get(operation.kind);
		if (category === undefined) {
			return false;
		}
		return this._handlers.has(operation.kind) && category >= 1 && category <= 4;
	}

	/** Responsibilities: _binary index result_. **/
	public evaluate(operation: StaticArrayBinaryIndexOperation): number {
		const category = this._categories.get(operation.kind);
		if (category === undefined) {
			return -1;
		}
		const handler = this._handlers.get(operation.kind);
		if (handler === undefined) {
			return -1;
		}
		if (category < 1 || category > 4) {
			return -1;
		}
		const value = handler(operation);
		if (!Number.isInteger(value) || value < 0) {
			return -1;
		}
		return value;
	}
}
