import type ts from "typescript";

/** Responsibilities: _namespace base collection request_. **/
export type NamespaceBaseRequest = {
	readonly module_path: string;
	readonly namespace: string;
	readonly additions: Set<string>;
};

/** Responsibilities: _import binding collection request_. **/
export type ImportBindingRequest = {
	readonly statement: ts.ImportDeclaration;
	readonly module_path: string;
	readonly additions: Set<string>;
	readonly exclusions: Set<string>;
};

/** Responsibilities: _namespace import collection request_. **/
export type NamespaceImportRequest = {
	readonly statement: ts.ImportDeclaration;
	readonly module_path: string;
	readonly additions: Set<string>;
};

/** Responsibilities: _namespace import selection state_. **/
export type NamespaceImportName = {
	readonly selected: boolean;
	readonly value: string;
};
