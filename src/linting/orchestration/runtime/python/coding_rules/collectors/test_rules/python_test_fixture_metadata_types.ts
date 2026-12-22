import type { AstCallableNode, AstClassNode, NormalizedAstFile } from "src/types";

export type PythonClassUsefixturesQuery = {
	readonly test: AstCallableNode;
	readonly classes: readonly AstClassNode[];
	readonly source_file: string;
	readonly source_text: string;
	readonly project_sources: ReadonlyMap<string, NormalizedAstFile>;
};

export type PythonDecoratorScanState = {
	readonly lines: readonly string[];
	readonly collected: string[];
	cursor: number;
	open_parentheses: number;
	found_decorator: boolean;
	current_trimmed_line: string;
};
