import type { AstCallableNode, AstClassNode, AstPythonImport, NormalizedAstFile } from "src/types";
export type PythonTestFixtureScope = {
	readonly source_file: string;
	readonly source: NormalizedAstFile;
	readonly source_text: string;
	readonly callable: AstCallableNode;
};

/** Responsibilities: _fixture registration metadata_. **/
export type PythonTestFixtureRegistration = {
	readonly names: string[];
	readonly autouse: boolean;
};

export type PythonTestFixtureScopesRequest = {
	readonly source_file: string;
	readonly source_text: string;
	readonly classes: readonly AstClassNode[];
	readonly functions: readonly AstCallableNode[];
	readonly project_sources: ReadonlyMap<string, NormalizedAstFile>;
	readonly project_source_texts: ReadonlyMap<string, string>;
};
export type PythonFixtureTestQuery = { readonly test: AstCallableNode };
/** Responsibilities: _test fixture scope lookup_. **/
export interface PythonTestFixtureScopesContract {
	for_test(query: PythonFixtureTestQuery): PythonTestFixtureScope[];
}

export type PythonFixtureDependencySelection = {
	readonly pending: Set<string>;
	readonly selected: Map<string, PythonTestFixtureScope>;
	readonly fixture_index: ReadonlyMap<string, PythonTestFixtureScope>;
};

export type PythonResolvedText = {
	readonly status: string;
	readonly value: string;
};

export type PythonResolvedBoolean = {
	readonly status: string;
	readonly value: boolean;
};

export type PythonStaticAssignmentQuery = { readonly name: string; readonly source_text: string };
export type PythonDecoratorBlockQuery = { readonly source_text: string; readonly declaration_line: number };
/** Responsibilities: _fixture decorator text query_. **/
export type PythonFixtureDecoratorTextQuery = {
	readonly decorator_text: string;
	readonly source_text: string;
};
export type PythonBooleanValueQuery = {
	readonly value: string;
	readonly source_text: string;
	readonly visited: ReadonlySet<string>;
};
export type PythonBooleanMappingQuery = {
	readonly name: string;
	readonly key: string;
	readonly source_text: string;
	readonly visited: ReadonlySet<string>;
};
export type PythonNamedAssignmentQuery = {
	readonly name: string;
	readonly source_text: string;
	readonly visited: ReadonlySet<string>;
};
export type PythonFixtureRegistrationNameQuery = {
	readonly constant_name: string;
	readonly source_text: string;
	readonly visited: ReadonlySet<string>;
};
export type PythonUsefixtureArgumentsQuery = { readonly arguments_text: string; readonly source_text: string };
export type PythonUsefixturesQuery = {
	readonly decorator_text: string;
	readonly source_text: string;
	readonly imports: readonly AstPythonImport[];
};
/** Responsibilities: _fixture decorator metadata queries_. **/
export interface PythonTestFixtureDecoratorMetadataContract {
	decorator_block(query: PythonDecoratorBlockQuery): string;
	fixture_decorator_names(query: PythonImportsQuery): Set<string>;
	registration(candidate: PythonTestFixtureScope): PythonTestFixtureRegistration;
}
/** Responsibilities: _fixture value lookup queries_. **/
export interface PythonFixtureValueIndexContract {
	boolean_value(query: PythonBooleanValueQuery): PythonResolvedBoolean;
	constant_mapping_boolean(query: PythonBooleanMappingQuery): PythonResolvedBoolean;
	constant_fixture_names(query: PythonNamedAssignmentQuery): string[];
	constant_fixture_name(query: PythonFixtureRegistrationNameQuery): PythonResolvedText;
}
/** Responsibilities: _usefixtures argument queries_. **/
export interface PythonTestFixtureUsefixtureArgumentsContract {
	literal_names(query: PythonUsefixtureArgumentsQuery): Set<string>;
	expanded_names(query: PythonUsefixtureArgumentsQuery): Set<string>;
}
export type PythonModuleUsefixturesQuery = { readonly source: NormalizedAstFile; readonly source_text: string };
export type PythonModuleMarkNamesQuery = {
	readonly expression: string;
	readonly source_text: string;
	readonly imports: readonly AstPythonImport[];
	readonly visited: ReadonlySet<string>;
};
export type PythonImportsQuery = { readonly imports: readonly AstPythonImport[] };
export type PythonAssignmentSpan = { readonly end: number; readonly text: string };
