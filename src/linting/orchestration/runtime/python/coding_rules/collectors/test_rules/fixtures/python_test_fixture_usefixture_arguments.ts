import type {
	PythonFixtureValueIndexContract,
	PythonUsefixtureArgumentsQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";

/** Responsibilities: _literal fixture name parsing_, _expanded fixture name resolution_. **/
export class PythonTestFixtureUsefixtureArguments {
	private readonly _values: PythonFixtureValueIndexContract;

	/** Responsibilities: _usefixtures argument parser initialization_. **/
	public constructor(values: PythonFixtureValueIndexContract) {
		this._values = values;
	}

	/** Responsibilities: _literal fixture argument names_. **/
	public literal_names(query: PythonUsefixtureArgumentsQuery): Set<string> {
		const names = new Set<string>();
		for (const match of query.arguments_text.matchAll(/["']([^"']+)["']/g)) {
			const value = match[1];
			if (value !== undefined) {
				names.add(value);
			}
		}
		return names;
	}

	/** Responsibilities: _expanded fixture argument names_. **/
	public expanded_names(query: PythonUsefixtureArgumentsQuery): Set<string> {
		const names = new Set<string>();
		for (const match of query.arguments_text.matchAll(/\*\s*([A-Za-z_]\w*)/g)) {
			const alias = match[1];
			if (alias === undefined) {
				continue;
			}
			const resolved_names = this._values.constant_fixture_names({
				name: alias,
				source_text: query.source_text,
				visited: new Set(),
			});
			for (const name of resolved_names) {
				names.add(name);
			}
		}
		return names;
	}
}
