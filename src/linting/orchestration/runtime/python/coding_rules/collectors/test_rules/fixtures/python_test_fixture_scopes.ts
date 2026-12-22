import { PYTHON_PARAMETRIZE_DECORATOR } from "src/constants";
import type {
	PythonTestFixtureDecoratorMetadataContract,
	PythonTestFixtureMetadataContract,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/protocols";
import { PythonTestFixtureSourceCatalog } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/python_test_fixture_source_catalog";
import type {
	PythonFixtureDependencySelection,
	PythonFixtureTestQuery,
	PythonTestFixtureScope,
	PythonTestFixtureScopesRequest,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _pytest fixture request resolution_, _fixture dependency selection_. **/
export class PythonTestFixtureScopes {
	private readonly _request: PythonTestFixtureScopesRequest;
	private readonly _metadata: PythonTestFixtureMetadataContract;
	private readonly _decorator_metadata: PythonTestFixtureDecoratorMetadataContract;
	private readonly _source_catalog: PythonTestFixtureSourceCatalog;

	/** Responsibilities: _callable fixture parameters_. **/
	private callable_parameter_names(callable: AstCallableNode): string[] {
		const untyped_parameters = [...callable.signature.untyped_parameters];
		const typed_parameter_names = callable.signature.typed_arguments.map((argument) => argument.name);
		const all_parameters = untyped_parameters.concat(typed_parameter_names);
		return all_parameters.filter((name) => name !== "self" && name !== "cls");
	}

	/** Responsibilities: _unparameterized test dependencies_. **/
	private test_parameter_names(test_query: PythonFixtureTestQuery): string[] {
		const decorators = test_query.test.declaration.decorators;
		if (decorators.includes(PYTHON_PARAMETRIZE_DECORATOR) || decorators.includes("expand")) {
			return [];
		}
		return this.callable_parameter_names(test_query.test);
	}

	/** Responsibilities: _class fixture markers_. **/
	private class_fixture_markers(class_query: PythonFixtureTestQuery): string[] {
		return this._metadata.class_usefixtures_names({
			test: class_query.test,
			classes: this._request.classes,
			source_file: this._request.source_file,
			source_text: this._request.source_text,
			project_sources: this._request.project_sources,
		});
	}

	/** Responsibilities: _local test fixture markers_. **/
	private test_fixture_markers(local_test_query: PythonFixtureTestQuery): string[] {
		const local_source = this._request.project_sources.get(this._request.source_file);
		if (local_source === undefined) {
			return [];
		}
		const decorator_text = this._decorator_metadata.decorator_block({
			source_text: this._request.source_text,
			declaration_line: local_test_query.test.identity.start,
		});
		const imports = local_source.source.python_imports ?? [];
		return this._metadata.usefixtures_names({
			decorator_text,
			source_text: this._request.source_text,
			imports,
		});
	}

	/** Responsibilities: _module fixture markers_. **/
	private module_fixture_markers(): string[] {
		const local_source = this._request.project_sources.get(this._request.source_file);
		if (local_source === undefined) {
			return [];
		}
		return this._metadata.module_usefixtures_names({
			source: local_source,
			source_text: this._request.source_text,
		});
	}

	/** Responsibilities: _test fixture dependency requests_. **/
	private requested_fixture_names(requested_test_query: PythonFixtureTestQuery): string[] {
		const test_parameters = this.test_parameter_names(requested_test_query);
		const local_test_markers = this.test_fixture_markers(requested_test_query);
		const class_markers = this.class_fixture_markers(requested_test_query);
		const local_module_markers = this.module_fixture_markers();
		return test_parameters.concat(local_test_markers, class_markers, local_module_markers);
	}

	/** Responsibilities: _fixture dependency selection_. **/
	private select_fixtures(fixture_closure: PythonFixtureDependencySelection): PythonTestFixtureScope[] {
		while (fixture_closure.pending.size > 0) {
			this.append_next_fixture(fixture_closure);
		}
		return Array.from(fixture_closure.selected.values());
	}

	/** Responsibilities: _next fixture dependency_. **/
	private append_next_fixture(pending_work: PythonFixtureDependencySelection): void {
		const next_pending = pending_work.pending.values().next();
		if (next_pending.done) {
			return;
		}
		const name = next_pending.value;
		pending_work.pending.delete(name);
		this.select_pending_fixture(pending_work, name);
	}

	/** Responsibilities: _fixture dependency selection_. **/
	private select_pending_fixture(pending_fixture_work: PythonFixtureDependencySelection, name: string): void {
		if (pending_fixture_work.selected.has(name)) {
			return;
		}
		const fixture = pending_fixture_work.fixture_index.get(name);
		if (fixture === undefined) {
			return;
		}
		pending_fixture_work.selected.set(name, fixture);
		for (const dependency of this.callable_parameter_names(fixture.callable)) {
			if (!pending_fixture_work.selected.has(dependency)) {
				pending_fixture_work.pending.add(dependency);
			}
		}
	}

	/** Responsibilities: _fixture collection setup_. **/
	public constructor(
		request: PythonTestFixtureScopesRequest,
		decorator_metadata: PythonTestFixtureDecoratorMetadataContract,
		metadata: PythonTestFixtureMetadataContract,
	) {
		this._request = request;
		this._decorator_metadata = decorator_metadata;
		this._metadata = metadata;
		this._source_catalog = new PythonTestFixtureSourceCatalog(request, this._decorator_metadata);
	}

	/** Responsibilities: _autouse fixture dependency names_. **/
	public autouse_fixture_names(candidates: readonly PythonTestFixtureScope[]): string[] {
		const names = new Set<string>();
		for (const fixture of candidates) {
			const registration = this._decorator_metadata.registration(fixture);
			if (!registration.autouse) {
				continue;
			}
			for (const name of registration.names) {
				names.add(name);
			}
		}
		return Array.from(names);
	}

	/** Responsibilities: _test fixture dependency closure_. **/
	public for_test(query: PythonFixtureTestQuery): PythonTestFixtureScope[] {
		const available_fixtures = this._source_catalog.available();
		const fixture_index = this._source_catalog.fixture_index(available_fixtures);
		const pending = new Set(this.requested_fixture_names(query));
		for (const name of this.autouse_fixture_names(available_fixtures)) {
			pending.add(name);
		}
		const selection: PythonFixtureDependencySelection = {
			pending,
			selected: new Map(),
			fixture_index,
		};
		return this.select_fixtures(selection);
	}
}
