import { AUTOUSE_OPTION, PYTHON_FOUND_STATUS, PYTHON_MISSING_STATUS, PYTHON_RESOLVED_STATUS } from "src/constants";
import type { PythonDecoratorScanState } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_metadata_types";
import type {
	PythonDecoratorBlockQuery,
	PythonFixtureDecoratorTextQuery,
	PythonFixtureValueIndexContract,
	PythonImportsQuery,
	PythonResolvedText,
	PythonTestFixtureRegistration,
	PythonTestFixtureScope,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";

/** Responsibilities: _Python fixture decorator metadata_, _autouse state_. **/
export class PythonTestFixtureDecoratorMetadata {
	private readonly _values: PythonFixtureValueIndexContract;

	/** Responsibilities: _decorator scan line collection_. **/
	private append_decorator_line(line: string, state: PythonDecoratorScanState): PythonDecoratorScanState {
		const current_trimmed_line = line.trim();
		if (current_trimmed_line.length === 0 && !state.found_decorator) {
			return { ...state, current_trimmed_line };
		}
		const closing_parentheses = line.match(/\)/g) ?? [];
		const opening_parentheses = line.match(/\(/g) ?? [];
		const parenthesis_delta = closing_parentheses.length - opening_parentheses.length;
		return {
			...state,
			current_trimmed_line,
			collected: [line, ...state.collected],
			open_parentheses: state.open_parentheses + parenthesis_delta,
			found_decorator: state.found_decorator || /^\s*@/.test(line),
		};
	}

	/** Responsibilities: _decorator scan completion_. **/
	private decorator_scan_finished(scan_state: PythonDecoratorScanState): boolean {
		const decorator_block_done = this.decorator_block_finished(scan_state);
		const prefix_done = this.prefix_finished(scan_state);
		return decorator_block_done || prefix_done;
	}

	/** Responsibilities: _decorator block completion_. **/
	private decorator_block_finished(block_state: PythonDecoratorScanState): boolean {
		if (!block_state.found_decorator || block_state.open_parentheses > 0) {
			return false;
		}
		const previous = block_state.lines[block_state.cursor] ?? "";
		return !/^\s*@/.test(previous);
	}

	/** Responsibilities: _decorator prefix completion_. **/
	private prefix_finished(prefix_state: PythonDecoratorScanState): boolean {
		const decorator_found = prefix_state.found_decorator;
		const current_line_empty = prefix_state.current_trimmed_line.length === 0;
		const parentheses_open = prefix_state.open_parentheses > 0;
		if (decorator_found || current_line_empty || parentheses_open) {
			return false;
		}
		if (prefix_state.current_trimmed_line.startsWith(")")) {
			return false;
		}
		return !prefix_state.current_trimmed_line.endsWith(",");
	}

	/** Responsibilities: _fixture registration name_. **/
	private registration_name(query: PythonFixtureDecoratorTextQuery): PythonResolvedText {
		const registration_match = /\bname\s*=\s*([A-Za-z_]\w*|["'][^"']+["'])/.exec(query.decorator_text);
		if (registration_match === null) {
			return { status: PYTHON_MISSING_STATUS, value: "" };
		}
		const registration = registration_match[1];
		if (registration === undefined) {
			return { status: PYTHON_MISSING_STATUS, value: "" };
		}
		const literal_match = /^["']([^"']+)["']$/.exec(registration);
		if (literal_match !== null && literal_match[1] !== undefined) {
			return { status: PYTHON_FOUND_STATUS, value: literal_match[1] };
		}
		return this._values.constant_fixture_name({
			constant_name: registration,
			source_text: query.source_text,
			visited: new Set(),
		});
	}

	/** Responsibilities: _pytest fixture option mappings_. **/
	private mapping_autouse_value(decorator_text: string, source_text: string): boolean {
		for (const match of decorator_text.matchAll(/\*\*\s*([A-Za-z_]\w*)/g)) {
			const options_name = match[1];
			if (options_name === undefined) {
				continue;
			}
			const resolved = this._values.constant_mapping_boolean({
				name: options_name,
				key: AUTOUSE_OPTION,
				source_text,
				visited: new Set(),
			});
			if (resolved.status === PYTHON_RESOLVED_STATUS && resolved.value) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _autouse option resolution_. **/
	private autouse_option_value(query: PythonFixtureDecoratorTextQuery): boolean {
		const direct_pattern = new RegExp(`\\b${AUTOUSE_OPTION}\\s*=\\s*([A-Za-z_]\\w*|True|False)\\b`);
		const direct_match = direct_pattern.exec(query.decorator_text);
		if (direct_match === null) {
			return this.mapping_autouse_value(query.decorator_text, query.source_text);
		}
		const direct_value = direct_match[1];
		if (direct_value === undefined) {
			return false;
		}
		const resolved = this._values.boolean_value({
			value: direct_value,
			source_text: query.source_text,
			visited: new Set(),
		});
		if (resolved.status === PYTHON_RESOLVED_STATUS) {
			return resolved.value;
		}
		return false;
	}

	/** Responsibilities: _pytest fixture registration metadata_. **/
	private fixture_registration(
		candidate: PythonTestFixtureScope,
		fixture_names: Set<string>,
	): PythonTestFixtureRegistration {
		const names = new Set([candidate.callable.identity.name]);
		const decorators = candidate.callable.declaration.decorators;
		if (!decorators.some((decorator) => fixture_names.has(decorator))) {
			return { names: [...names], autouse: false };
		}
		const decorator_text = this.decorator_block({
			source_text: candidate.source_text,
			declaration_line: candidate.callable.identity.start,
		});
		const registered_name = this.registration_name({ decorator_text, source_text: candidate.source_text });
		if (registered_name.status === PYTHON_FOUND_STATUS) {
			names.add(registered_name.value);
		}
		return {
			names: [...names],
			autouse: this.autouse_option_value({ decorator_text, source_text: candidate.source_text }),
		};
	}

	/** Responsibilities: _fixture decorator metadata initialization_. **/
	public constructor(values: PythonFixtureValueIndexContract) {
		this._values = values;
	}

	/** Responsibilities: _decorator block scanning_. **/
	public decorator_block(query: PythonDecoratorBlockQuery): string {
		let state: PythonDecoratorScanState = {
			lines: query.source_text.split(/\r?\n/),
			collected: [],
			cursor: query.declaration_line - 1,
			open_parentheses: 0,
			found_decorator: false,
			current_trimmed_line: "",
		};
		while (state.cursor >= 0 && query.declaration_line - state.cursor <= 20) {
			const line = state.lines[state.cursor] ?? "";
			const updated_state = this.append_decorator_line(line, state);
			state = { ...updated_state, cursor: updated_state.cursor - 1 };
			if (this.decorator_scan_finished(state)) {
				break;
			}
		}
		return state.collected.join("\n");
	}

	/** Responsibilities: _fixture decorator names_. **/
	public fixture_decorator_names(query: PythonImportsQuery): Set<string> {
		const names = new Set(["fixture"]);
		for (const item of query.imports) {
			for (const imported of item.names) {
				if (item.kind === "import" && imported.name === "pytest") {
					names.add(`${imported.alias || "pytest"}.fixture`);
				}
				if (item.kind === "from" && item.module === "pytest" && imported.name === "fixture") {
					names.add(imported.alias || "fixture");
				}
			}
		}
		return names;
	}

	/** Responsibilities: _pytest fixture registration metadata_. **/
	public registration(candidate: PythonTestFixtureScope): PythonTestFixtureRegistration {
		const imports = candidate.source.source.python_imports ?? [];
		const fixture_names = this.fixture_decorator_names({ imports });
		return this.fixture_registration(candidate, fixture_names);
	}
}
