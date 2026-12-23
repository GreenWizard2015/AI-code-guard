import { PYTHON_CONFTEST_FILE_NAME } from "src/constants";
import type {
	PythonTestFixtureDecoratorMetadataContract,
	PythonTestFixtureScope,
	PythonTestFixtureScopesRequest,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type { NormalizedAstFile } from "src/types";
import type { AstCallableNode } from "src/types";

/** Responsibilities: _fixture source lookup_, _fixture name indexing_. **/
export class PythonTestFixtureSourceCatalog {
	private readonly _request: PythonTestFixtureScopesRequest;
	private readonly _decorator_metadata: PythonTestFixtureDecoratorMetadataContract;

	/** Responsibilities: _local fixture callable enumeration_. **/
	private local_callables(): AstCallableNode[] {
		const callables = [...this._request.functions];
		for (const class_node of this._request.classes) {
			callables.push(...class_node.structure.methods);
		}
		return callables;
	}

	/** Responsibilities: _source fixture collection_. **/
	private source_fixtures(
		source_file: string,
		source: NormalizedAstFile,
		source_text: string,
		callables: readonly AstCallableNode[],
	): PythonTestFixtureScope[] {
		const fixtures: PythonTestFixtureScope[] = [];
		const imports = source.source.python_imports ?? [];
		const fixture_names = this._decorator_metadata.fixture_decorator_names({ imports });
		for (const callable of callables) {
			if (!callable.declaration.decorators.some((decorator) => fixture_names.has(decorator))) {
				continue;
			}
			fixtures.push({ source_file, source, source_text, callable });
		}
		return fixtures;
	}

	/** Responsibilities: _test source directory_. **/
	private test_directory(): string {
		const path_parts = this._request.source_file.replaceAll("\\", "/").split("/");
		path_parts.pop();
		return path_parts.join("/");
	}

	/** Responsibilities: _nearest conftest fixture collection_. **/
	private conftest_fixtures(test_directory: string): PythonTestFixtureScope[] {
		const fixtures: PythonTestFixtureScope[] = [];
		for (const [source_file, source] of this._request.project_sources) {
			if (!this.is_applicable_conftest(source_file, test_directory)) {
				continue;
			}
			const source_text = this._request.project_source_texts.get(source_file);
			if (source_text !== undefined) {
				fixtures.push(...this.source_fixtures(source_file, source, source_text, source.source.functions));
			}
		}
		return fixtures.sort((left, right) => left.source_file.length - right.source_file.length);
	}

	/** Responsibilities: _conftest applicability_. **/
	private is_applicable_conftest(source_file: string, test_directory: string): boolean {
		const source_path_parts = source_file.replaceAll("\\", "/").split("/");
		if (source_path_parts.at(-1) !== PYTHON_CONFTEST_FILE_NAME) {
			return false;
		}
		source_path_parts.pop();
		const directory = source_path_parts.join("/");
		return test_directory === directory || test_directory.startsWith(`${directory}/`);
	}

	/** Responsibilities: _fixture source index initialization_. **/
	public constructor(
		request: PythonTestFixtureScopesRequest,
		decorator_metadata: PythonTestFixtureDecoratorMetadataContract,
	) {
		this._request = request;
		this._decorator_metadata = decorator_metadata;
	}

	/** Responsibilities: _fixture name indexing_. **/
	public fixture_index(candidates: readonly PythonTestFixtureScope[]): Map<string, PythonTestFixtureScope> {
		const index = new Map<string, PythonTestFixtureScope>();
		for (const candidate of candidates) {
			const registration = this._decorator_metadata.registration(candidate);
			for (const name of registration.names) {
				index.set(name, candidate);
			}
		}
		return index;
	}

	/** Responsibilities: _fixtures available to test_. **/
	public available(): PythonTestFixtureScope[] {
		const fixtures = this.conftest_fixtures(this.test_directory());
		const local_source = this._request.project_sources.get(this._request.source_file);
		if (local_source === undefined) {
			return fixtures;
		}
		const local_fixtures = this.source_fixtures(
			this._request.source_file,
			local_source,
			this._request.source_text,
			this.local_callables(),
		);
		return fixtures.concat(local_fixtures);
	}
}
