import type { PythonClassUsefixturesQuery } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_metadata_types";
import type {
	PythonDecoratorBlockQuery,
	PythonImportsQuery,
	PythonModuleUsefixturesQuery,
	PythonResolvedText,
	PythonStaticAssignmentQuery,
	PythonTestFixtureRegistration,
	PythonTestFixtureScope,
	PythonUsefixturesQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";

/** Responsibilities: _Python assignment lookup_. **/
export interface PythonStaticAssignmentIndexContract {
	static_assignment_expression(query: PythonStaticAssignmentQuery): PythonResolvedText;
	assignment_alias(value: string): string;
}

/** Responsibilities: _Python fixture metadata lookup_. **/
export interface PythonTestFixtureMetadataContract {
	usefixtures_names(query: PythonUsefixturesQuery): string[];
	module_usefixtures_names(query: PythonModuleUsefixturesQuery): string[];
	class_usefixtures_names(query: PythonClassUsefixturesQuery): string[];
}

/** Responsibilities: _fixture decorator metadata lookup_. **/
export interface PythonTestFixtureDecoratorMetadataContract {
	decorator_block(query: PythonDecoratorBlockQuery): string;
	fixture_decorator_names(query: PythonImportsQuery): Set<string>;
	registration(candidate: PythonTestFixtureScope): PythonTestFixtureRegistration;
}
