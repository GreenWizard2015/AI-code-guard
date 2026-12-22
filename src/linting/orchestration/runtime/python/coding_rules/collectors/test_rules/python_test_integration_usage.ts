import { PYTHON_SETUP_NAMES } from "src/constants";
import { PythonTestFixtureDecoratorMetadata } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/python_test_fixture_decorator_metadata";
import { PythonTestFixtureMetadata } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/python_test_fixture_metadata";
import { PythonTestFixtureScopes } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/python_test_fixture_scopes";
import { PythonFixtureValueIndex } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_fixture_value_index";
import { PythonImportedHelperIntegrationScanner } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_imported_helper_integration_scanner";
import { PythonStaticAssignmentIndex } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_static_assignment_index";
import { PythonTestCaseIntegrationUsage } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_case_integration_usage";
import { PythonTestClassHierarchy } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_class_hierarchy";
import type {
	PythonTestCaseIntegrationUsageContract,
	PythonTestIntegrationUsageContract,
	PythonTestIntegrationUsageRequest,
	PythonTestIntegrationUse,
	PythonTestFixtureAnalysis,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import type { PythonTestFixtureScopesContract } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { AstClassNode, AstPythonImport } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _Python test case collection_, _integration usage aggregation_. **/
export class PythonTestIntegrationUsage implements PythonTestIntegrationUsageContract {
	private readonly _classes: readonly AstClassNode[];
	private readonly _class_hierarchy: PythonTestClassHierarchy;
	private readonly _functions: readonly AstCallableNode[];
	private readonly _imports: readonly AstPythonImport[];
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _request: PythonTestIntegrationUsageRequest;
	private readonly _imported_helper_scanner: PythonImportedHelperIntegrationScanner;

	/** Responsibilities: _module test case collection_. **/
	private function_cases(case_usage: PythonTestCaseIntegrationUsageContract): PythonTestIntegrationUse[] {
		const module_setup = this._functions.filter((method) => PYTHON_SETUP_NAMES.has(method.identity.name));
		const tests = this._functions.filter(
			(method) => !method.identity.nested && method.identity.name.startsWith("test"),
		);
		return tests.map((test) => ({
			line: test.identity.start + 1,
			has_integration_import: case_usage.uses_integration(test, this._functions, module_setup, "include"),
			is_test_case: true,
		}));
	}

	/** Responsibilities: _class test case collection_. **/
	private class_cases(case_usage: PythonTestCaseIntegrationUsageContract): PythonTestIntegrationUse[] {
		const cases: PythonTestIntegrationUse[] = [];
		const module_setup = this._functions.filter((method) => PYTHON_SETUP_NAMES.has(method.identity.name));
		for (const class_node of this._classes) {
			const class_scope = this._class_hierarchy.scope(class_node);
			for (const test of class_scope.test_methods) {
				cases.push({
					line: test.identity.start + 1,
					has_integration_import: case_usage.uses_integration(test, class_scope.methods, module_setup, "include"),
					is_test_case: true,
				});
			}
		}
		return cases;
	}

	/** Responsibilities: _test integration-use dependencies_. **/
	private fixture_analysis(): PythonTestFixtureAnalysis {
		const decorator_values = new PythonFixtureValueIndex(new PythonStaticAssignmentIndex());
		const decorator_metadata = new PythonTestFixtureDecoratorMetadata(decorator_values);
		const fixture_values = new PythonFixtureValueIndex(new PythonStaticAssignmentIndex());
		return {
			decorator_metadata,
			metadata: new PythonTestFixtureMetadata(decorator_metadata, new PythonStaticAssignmentIndex(), fixture_values),
		};
	}

	/** Responsibilities: _test fixture scopes_. **/
	private fixture_scopes(): PythonTestFixtureScopesContract {
		const { source, project } = this._request;
		const fixture_analysis = this.fixture_analysis();
		return new PythonTestFixtureScopes(
			{
				source_file: source.source_file,
				source_text: source.source_text,
				classes: source.classes,
				functions: source.functions,
				project_sources: project.project_sources,
				project_source_texts: project.project_source_texts,
			},
			fixture_analysis.decorator_metadata,
			fixture_analysis.metadata,
		);
	}

	/** Responsibilities: _integration usage request ownership_. **/
	public constructor(request: PythonTestIntegrationUsageRequest) {
		const { source, project, analysis } = request;
		this._request = request;
		this._classes = source.classes;
		this._class_hierarchy = new PythonTestClassHierarchy(source.classes, analysis.framework_identity);
		this._functions = source.functions;
		this._imports = source.imports;
		this._path_syntax = analysis.path_syntax;
		this._imported_helper_scanner = new PythonImportedHelperIntegrationScanner(
			source.source_file,
			source.imports,
			project.project_sources,
			project.import_session,
			analysis.path_syntax,
		);
	}

	/** Responsibilities: _file-level integration marker lookup_. **/
	public marker_imported(): boolean {
		const integration_import_present = this._imports.some((item) =>
			this._path_syntax.integration_import_present([item.module]),
		);
		if (integration_import_present) {
			return true;
		}
		return this._imported_helper_scanner.marker_imported();
	}

	/** Responsibilities: _test integration-use collection_. **/
	public cases(): PythonTestIntegrationUse[] {
		const fixture_scopes = this.fixture_scopes();
		const case_usage = new PythonTestCaseIntegrationUsage(this._request, fixture_scopes);
		const cases = this.function_cases(case_usage);
		cases.push(...this.class_cases(case_usage));
		return cases;
	}
}
