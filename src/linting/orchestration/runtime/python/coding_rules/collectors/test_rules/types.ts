import type {
	PythonTestFixtureDecoratorMetadataContract,
	PythonTestFixtureMetadataContract,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/protocols";
import type { PythonResolvedText } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type { PythonTestFrameworkIdentityContract } from "src/python_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { PythonImportSessionContract } from "src/source_protocols";
import type { AstClassNode, AstPythonImport, NamedLine } from "src/types";
import type { AstCallableNode } from "src/types";
import type { NormalizedAstFile } from "src/types";

export type PythonTestIntegrationUse = {
	readonly line: number;
	readonly has_integration_import: boolean;
	readonly is_test_case: boolean;
};

export type PythonScopeNameQuery = { readonly scope: AstCallableNode; readonly imported_name: string };
export type PythonNestedLineQuery = { readonly scope: AstCallableNode; readonly line: number };
export type PythonReferenceMatch = {
	readonly reference: NamedLine;
	readonly scope: AstCallableNode;
	readonly name: string;
};
export type PythonHelperCollection = {
	readonly scope: AstCallableNode;
	readonly scopes: AstCallableNode[];
	readonly methods: readonly AstCallableNode[];
};

export type PythonTestClassScope = {
	readonly methods: readonly AstCallableNode[];
	readonly test_methods: readonly AstCallableNode[];
	readonly is_unittest: boolean;
};

export type PythonTestClassQuery = { readonly class_node: AstClassNode };
export type PythonTestClassVisit = { readonly class_node: AstClassNode; readonly visited: Set<string> };
export type PythonTestBaseClassVisit = { readonly base_name: string; readonly visited: Set<string> };
export type PythonTestClassBaseQuery = { readonly base_name: string; readonly matches: AstClassNode[] };
export type PythonTestEffectiveMethods = {
	readonly class_node: AstClassNode;
	readonly visited_classes: Set<string>;
	readonly method_names: Set<string>;
	readonly methods: AstCallableNode[];
};
export type PythonTestMethodClassification = {
	readonly methods: readonly AstCallableNode[];
	readonly is_unittest: boolean;
};

export type PythonTestIntegrationSource = {
	readonly source_file: string;
	readonly source_text: string;
	readonly classes: readonly AstClassNode[];
	readonly functions: readonly AstCallableNode[];
	readonly imports: readonly AstPythonImport[];
};

export type PythonTestIntegrationProject = {
	readonly project_sources: ReadonlyMap<string, NormalizedAstFile>;
	readonly project_source_texts: ReadonlyMap<string, string>;
	readonly import_session: PythonImportSessionContract;
};

export type PythonTestIntegrationAnalysis = {
	readonly framework_identity: PythonTestFrameworkIdentityContract;
	readonly path_syntax: TestIntegrationPathSyntaxContract;
	readonly symbol_references: readonly NamedLine[];
};

export type PythonTestIntegrationUsageRequest = {
	readonly source: PythonTestIntegrationSource;
	readonly project: PythonTestIntegrationProject;
	readonly analysis: PythonTestIntegrationAnalysis;
};

export type PythonIntegrationFixtureMode = "include" | "exclude";

export type PythonTestFixtureAnalysis = {
	readonly decorator_metadata: PythonTestFixtureDecoratorMetadataContract;
	readonly metadata: PythonTestFixtureMetadataContract;
};

/** Responsibilities: _test case usage queries_. **/
export interface PythonTestCaseIntegrationUsageContract {
	uses_integration(
		test: AstCallableNode,
		class_methods: readonly AstCallableNode[],
		module_setup: readonly AstCallableNode[],
		fixture_mode: PythonIntegrationFixtureMode,
	): boolean;
}

/** Responsibilities: _test integration usage queries_. **/
export interface PythonTestIntegrationUsageContract {
	marker_imported(): boolean;
	cases(): PythonTestIntegrationUse[];
}

/** Responsibilities: _hidden operation findings_. **/
export interface PythonTestHiddenOperationsContract {
	violations(): ViolationContract[];
}

export type PythonBooleanMappingValueQuery = {
	readonly value: string;
	readonly name: string;
	readonly key: string;
	readonly source_text: string;
	readonly visited: ReadonlySet<string>;
};

export type PythonAssignmentExpression = { readonly value: string };
export type PythonAssignmentValueCache = Map<string, PythonResolvedText>;
export type PythonAssignmentCache = Map<string, PythonAssignmentValueCache>;
