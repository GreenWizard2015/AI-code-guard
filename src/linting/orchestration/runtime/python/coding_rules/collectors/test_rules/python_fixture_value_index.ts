import {
	PYTHON_FOUND_STATUS,
	PYTHON_MISSING_STATUS,
	PYTHON_RESOLVED_STATUS,
	PYTHON_UNRESOLVED_STATUS,
} from "src/constants";
import type { PythonStaticAssignmentIndexContract } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/protocols";
import type {
	PythonBooleanMappingQuery,
	PythonBooleanValueQuery,
	PythonFixtureRegistrationNameQuery,
	PythonNamedAssignmentQuery,
	PythonResolvedBoolean,
	PythonResolvedText,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type {
	PythonAssignmentExpression,
	PythonBooleanMappingValueQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";

/** Responsibilities: _fixture option lookup_, _fixture name resolution_. **/
export class PythonFixtureValueIndex {
	private readonly _assignments: PythonStaticAssignmentIndexContract;

	/** Responsibilities: _fixture mapping expression pattern_. **/
	private mapping_pattern(key: string): RegExp {
		const escaped_key = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		return new RegExp(
			`\\*\\s*([A-Za-z_]\\w*)|(?:["']${escaped_key}["']|\\b${escaped_key}\\b)\\s*:\\s*(True|False|[A-Za-z_]\\w*)`,
			"g",
		);
	}

	/** Responsibilities: _fixture mapping entry resolution_. **/
	private mapping_value(mapping_query: PythonBooleanMappingValueQuery): PythonResolvedBoolean {
		let resolved: PythonResolvedBoolean = { status: PYTHON_UNRESOLVED_STATUS, value: false };
		for (const entry of mapping_query.value.matchAll(this.mapping_pattern(mapping_query.key))) {
			resolved = this.next_mapping_value(resolved, entry, mapping_query);
		}
		return resolved;
	}

	/** Responsibilities: _mapping spread value fold_. **/
	private next_mapping_value(
		current: PythonResolvedBoolean,
		entry: RegExpMatchArray,
		fold_query: PythonBooleanMappingValueQuery,
	): PythonResolvedBoolean {
		const spread_name = entry[1];
		const resolved = this.mapping_entry_value(entry, fold_query);
		if (spread_name === undefined || resolved.status === PYTHON_RESOLVED_STATUS) {
			return resolved;
		}
		return current;
	}

	/** Responsibilities: _single mapping option resolution_. **/
	private mapping_entry_value(
		entry: RegExpMatchArray,
		entry_query: PythonBooleanMappingValueQuery,
	): PythonResolvedBoolean {
		const spread_name = entry[1];
		const option_value = entry[2];
		const next_visited = new Set(entry_query.visited);
		next_visited.add(entry_query.name);
		if (spread_name !== undefined) {
			return this.constant_mapping_boolean({
				name: spread_name,
				key: entry_query.key,
				source_text: entry_query.source_text,
				visited: next_visited,
			});
		}
		if (option_value === undefined) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		return this.boolean_value({ value: option_value, source_text: entry_query.source_text, visited: next_visited });
	}

	/** Responsibilities: _mapping option resolution_. **/
	private mapping_assignment_value(
		query: PythonBooleanMappingQuery,
		assignment: PythonResolvedText,
	): PythonResolvedBoolean {
		const resolved = this.mapping_value({
			value: assignment.value,
			name: query.name,
			key: query.key,
			source_text: query.source_text,
			visited: query.visited,
		});
		if (resolved.status === PYTHON_RESOLVED_STATUS) {
			return resolved;
		}
		const alias = this._assignments.assignment_alias(assignment.value);
		if (alias.length === 0) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		const visited = new Set([...query.visited, query.name]);
		return this.constant_mapping_boolean({ ...query, name: alias, visited });
	}

	/** Responsibilities: _literal fixture name extraction_. **/
	private literal_fixture_names(assignment: PythonAssignmentExpression): string[] {
		const names: string[] = [];
		for (const match of assignment.value.matchAll(/["']([^"']+)["']/g)) {
			const name = match[1];
			if (name !== undefined) {
				names.push(name);
			}
		}
		return names;
	}

	/** Responsibilities: _fixture name alias traversal_. **/
	private aliased_fixture_names(query: PythonNamedAssignmentQuery, assignment_value: string): string[] {
		const alias = this._assignments.assignment_alias(assignment_value);
		if (alias.length === 0) {
			return [];
		}
		const visited = new Set(query.visited);
		visited.add(query.name);
		return this.constant_fixture_names({ name: alias, source_text: query.source_text, visited });
	}

	/** Responsibilities: _fixture registration literal_. **/
	private assigned_fixture_name(assignment: PythonResolvedText): PythonResolvedText {
		const literal_match = /["']([^"']+)['"]/.exec(assignment.value);
		if (literal_match === null || literal_match[1] === undefined) {
			return { status: PYTHON_MISSING_STATUS, value: "" };
		}
		return { status: PYTHON_FOUND_STATUS, value: literal_match[1] };
	}

	/** Responsibilities: _single fixture alias traversal_. **/
	private aliased_fixture_name(
		query: PythonFixtureRegistrationNameQuery,
		assignment: PythonAssignmentExpression,
	): PythonResolvedText {
		const alias = this._assignments.assignment_alias(assignment.value);
		if (alias.length === 0) {
			return { status: PYTHON_MISSING_STATUS, value: "" };
		}
		const visited = new Set(query.visited);
		visited.add(query.constant_name);
		return this.constant_fixture_name({ constant_name: alias, source_text: query.source_text, visited });
	}

	/** Responsibilities: _fixture value lookup initialization_. **/
	public constructor(assignments: PythonStaticAssignmentIndexContract) {
		this._assignments = assignments;
	}

	/** Responsibilities: _fixture option boolean values_. **/
	public boolean_value(query: PythonBooleanValueQuery): PythonResolvedBoolean {
		if (query.value === "True" || query.value === "False") {
			return { status: PYTHON_RESOLVED_STATUS, value: query.value === "True" };
		}
		if (query.visited.has(query.value)) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		const assignment = this._assignments.static_assignment_expression({
			name: query.value,
			source_text: query.source_text,
		});
		if (assignment.status === PYTHON_MISSING_STATUS) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		const visited = new Set([...query.visited, query.value]);
		return this.boolean_value({ ...query, value: assignment.value.trim(), visited });
	}

	/** Responsibilities: _fixture option mapping lookup_. **/
	public constant_mapping_boolean(query: PythonBooleanMappingQuery): PythonResolvedBoolean {
		if (query.visited.has(query.name)) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		const assignment = this._assignments.static_assignment_expression({
			name: query.name,
			source_text: query.source_text,
		});
		if (assignment.status === PYTHON_MISSING_STATUS) {
			return { status: PYTHON_UNRESOLVED_STATUS, value: false };
		}
		return this.mapping_assignment_value(query, assignment);
	}

	/** Responsibilities: _fixture name constant resolution_. **/
	public constant_fixture_names(query: PythonNamedAssignmentQuery): string[] {
		if (query.visited.has(query.name)) {
			return [];
		}
		const assignment = this._assignments.static_assignment_expression({
			name: query.name,
			source_text: query.source_text,
		});
		if (assignment.status === PYTHON_MISSING_STATUS) {
			return [];
		}
		const assignment_expression = { value: assignment.value };
		const literal_names = this.literal_fixture_names(assignment_expression);
		if (literal_names.length > 0) {
			return literal_names;
		}
		return this.aliased_fixture_names(query, assignment_expression.value);
	}

	/** Responsibilities: _single fixture constant resolution_. **/
	public constant_fixture_name(query: PythonFixtureRegistrationNameQuery): PythonResolvedText {
		if (query.visited.has(query.constant_name)) {
			return { status: PYTHON_MISSING_STATUS, value: "" };
		}
		const assignment = this._assignments.static_assignment_expression({
			name: query.constant_name,
			source_text: query.source_text,
		});
		if (assignment.status === PYTHON_MISSING_STATUS) {
			return assignment;
		}
		const assigned_name = this.assigned_fixture_name(assignment);
		if (assigned_name.status === PYTHON_FOUND_STATUS) {
			return assigned_name;
		}
		return this.aliased_fixture_name(query, { value: assignment.value });
	}
}
