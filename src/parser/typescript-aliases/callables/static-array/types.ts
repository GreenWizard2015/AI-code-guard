import type ts from "typescript";

export type StaticArrayBinaryIndexOperation = {
	kind: ts.SyntaxKind;
	left: number;
	right: number;
};

export type CallableIndexOperationHandler = (operation: StaticArrayBinaryIndexOperation) => number;
