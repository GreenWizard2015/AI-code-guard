import { PYTHON_SETUP_NAMES } from "src/constants";
import { PythonImportedHelperIntegrationScanner } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_imported_helper_integration_scanner";
import type {
	PythonTestFixtureScope,
	PythonTestFixtureScopesContract,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import { PythonTestScopeBindingIndex } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_scope_binding_index";
import type {
	PythonHelperCollection,
	PythonIntegrationFixtureMode,
	PythonTestIntegrationUsageRequest,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import { PythonTestFrameworkIdentity } from "src/linting/orchestration/runtime/test-targets/python_test_framework_identity";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { PythonImportSessionContract } from "src/source_protocols";
import type { AstPythonImport, NormalizedAstFile } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _Python test integration usage_, _scope binding analysis_. **/
export class PythonTestCaseIntegrationUsage {
	private readonly _scope_bindings: PythonTestScopeBindingIndex;
	private readonly _imports: readonly AstPythonImport[];
	private readonly _path_syntax: TestIntegrationPathSyntaxContract;
	private readonly _source_file: string;
	private readonly _fixture_project_sources: ReadonlyMap<string, NormalizedAstFile>;
	private readonly _fixture_source_texts: ReadonlyMap<string, string>;
	private readonly _fixture_import_session: PythonImportSessionContract;
	private readonly _imported_helper_scanner: PythonImportedHelperIntegrationScanner;
	private readonly _fixture_scopes: PythonTestFixtureScopesContract;

	/** Responsibilities: _reachable helper collection_. **/
	private append_reachable_helpers(request: PythonHelperCollection): void {
		for (const helper of request.methods) {
			if (request.scopes.includes(helper)) {
				continue;
			}
			if (!this._scope_bindings.uses_local_name({ scope: request.scope, imported_name: helper.identity.name })) {
				continue;
			}
			request.scopes.push(helper);
		}
	}

	/** Responsibilities: _wildcard import exports_. **/
	private exported_import_names(item: AstPythonImport): readonly string[] {
		if (!item.names.some((imported) => imported.name === "*")) {
			return [];
		}
		const imported_file = this._fixture_import_session.resolve_import({
			importer: this._source_file,
			specifier: item.module,
		});
		const imported_source = this._fixture_project_sources.get(imported_file);
		if (imported_source === undefined) {
			return [];
		}
		return imported_source.module_declarations.python_exports;
	}

	/** Responsibilities: _import name usage_. **/
	private import_name_used(item: AstPythonImport, integration_scopes: readonly AstCallableNode[]): boolean {
		const names = this._scope_bindings.imported_names(item, this.exported_import_names(item));
		for (const scope of integration_scopes) {
			if (names.some((name) => this._scope_bindings.uses_local_name({ scope, imported_name: name }))) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _test integration import usage_. **/
	private integration_import_used(test_scopes: readonly AstCallableNode[]): boolean {
		for (const item of this._imports) {
			if (!this._path_syntax.integration_import_present([item.module])) {
				continue;
			}
			const import_scoped = test_scopes.some(
				(scope) => item.line >= scope.identity.start && item.line <= scope.identity.end,
			);
			if (import_scoped) {
				return true;
			}
			if (this.import_name_used(item, test_scopes)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _imported E2E helper usage_. **/
	private imported_helper_used(helper_scopes: readonly AstCallableNode[]): boolean {
		const imported_helpers = this._imported_helper_scanner.binding_names();
		for (const scope of helper_scopes) {
			if (imported_helpers.some((name) => this._scope_bindings.uses_local_name({ scope, imported_name: name }))) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _external fixture integration_. **/
	private external_fixture_uses(fixture: PythonTestFixtureScope): boolean {
		if (fixture.source_file === this._source_file) {
			return false;
		}
		const usage = new PythonTestCaseIntegrationUsage(this.external_fixture_request(fixture), this._fixture_scopes);
		const source = fixture.source;
		const module_setup = source.source.functions.filter((method) => PYTHON_SETUP_NAMES.has(method.identity.name));
		const methods = source.source.classes.flatMap((node) => node.structure.methods);
		return usage.uses_integration(fixture.callable, methods, module_setup, "exclude");
	}

	/** Responsibilities: _external fixture usage inputs_. **/
	private external_fixture_request(fixture: PythonTestFixtureScope): PythonTestIntegrationUsageRequest {
		const source = fixture.source;
		const imports = source.source.python_imports ?? [];
		return {
			source: {
				source_file: fixture.source_file,
				source_text: fixture.source_text,
				classes: source.source.classes,
				functions: source.source.functions,
				imports,
			},
			project: {
				project_sources: this._fixture_project_sources,
				project_source_texts: this._fixture_source_texts,
				import_session: this._fixture_import_session,
			},
			analysis: {
				symbol_references: source.references.symbol_references,
				path_syntax: this._path_syntax,
				framework_identity: new PythonTestFrameworkIdentity(source.references.reference_aliases, imports),
			},
		};
	}

	/** Responsibilities: _local integration import usage_. **/
	private local_integration_used(scopes: readonly AstCallableNode[]): boolean {
		if (this.integration_import_used(scopes)) {
			return true;
		}
		return this.imported_helper_used(scopes);
	}

	/** Responsibilities: _external fixture integration usage_. **/
	private external_integration_used(fixtures: readonly PythonTestFixtureScope[]): boolean {
		for (const fixture of fixtures) {
			if (this.external_fixture_uses(fixture)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _test case integration inputs_. **/
	public constructor(request: PythonTestIntegrationUsageRequest, fixture_scopes: PythonTestFixtureScopesContract) {
		const { source, project, analysis } = request;
		this._source_file = source.source_file;
		this._scope_bindings = new PythonTestScopeBindingIndex(source.functions, analysis.symbol_references);
		this._imports = source.imports;
		this._path_syntax = analysis.path_syntax;
		this._fixture_project_sources = project.project_sources;
		this._fixture_source_texts = project.project_source_texts;
		this._fixture_import_session = project.import_session;
		this._imported_helper_scanner = new PythonImportedHelperIntegrationScanner(
			source.source_file,
			source.imports,
			project.project_sources,
			project.import_session,
			analysis.path_syntax,
		);
		this._fixture_scopes = fixture_scopes;
	}

	/** Responsibilities: _test dependency scopes_. **/
	public test_scopes(
		test: AstCallableNode,
		methods: readonly AstCallableNode[],
		module_setup: readonly AstCallableNode[],
		fixtures: readonly AstCallableNode[],
	): AstCallableNode[] {
		const setup_methods = methods.filter((method) => PYTHON_SETUP_NAMES.has(method.identity.name));
		const scopes = [test, ...setup_methods, ...module_setup, ...fixtures];
		let processed = 0;
		while (processed < scopes.length) {
			const scope = scopes[processed];
			if (scope !== undefined) {
				this.append_reachable_helpers({ scope, scopes, methods });
			}
			processed += 1;
		}
		return scopes;
	}

	/** Responsibilities: _integration usage queries_. **/
	public uses_integration(
		test: AstCallableNode,
		class_methods: readonly AstCallableNode[],
		module_setup: readonly AstCallableNode[],
		fixture_mode: PythonIntegrationFixtureMode,
	): boolean {
		let fixture_scopes: PythonTestFixtureScope[] = [];
		if (fixture_mode === "include") {
			fixture_scopes = this._fixture_scopes.for_test({ test });
		}
		const local_fixture_scopes = fixture_scopes
			.filter((fixture) => fixture.source_file === this._source_file)
			.map((fixture) => fixture.callable);
		const test_scopes = this.test_scopes(test, class_methods, module_setup, local_fixture_scopes);
		if (this.local_integration_used(test_scopes)) {
			return true;
		}
		return this.external_integration_used(fixture_scopes);
	}
}
