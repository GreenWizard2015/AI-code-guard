import {
	PYTHON_FOUND_STATUS,
	PYTHON_MISSING_STATUS,
} from "src/constants";
import type {
	PythonResolvedText,
	PythonStaticAssignmentQuery,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/python_test_fixture_scope_types";
import type {
	PythonAssignmentCache,
	PythonAssignmentExpression,
} from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/types";
import type { PythonStaticAssignmentIndexContract } from "src/linting/orchestration/runtime/python/coding_rules/collectors/test_rules/fixtures/protocols";

/** Responsibilities: _Python static assignment cache_, _assignment alias lookup_. **/
export class PythonStaticAssignmentIndex implements PythonStaticAssignmentIndexContract {
	private readonly _assignment_cache: PythonAssignmentCache;

	/** Responsibilities: _assignment source search_. **/
	private search_assignment(name: string, source_text: string): PythonResolvedText {
		const escaped_name = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const assignment_pattern = new RegExp(`^\\s*${escaped_name}\\s*=\\s*(.*)$`);
		const lines = source_text.split(/\r?\n/);
		for (let index = 0; index < lines.length; index += 1) {
			const current_line = lines[index] ?? "";
			const match = assignment_pattern.exec(current_line);
			if (match === null) {
				continue;
			}
			const first_line = match[1] ?? "";
			const expression = this.collect_assignment_expression(lines, index, first_line);
			return { status: PYTHON_FOUND_STATUS, value: expression.value };
		}
		return { status: PYTHON_MISSING_STATUS, value: "" };
	}

	/** Responsibilities: _multiline assignment extent_. **/
	private collect_assignment_expression(
		lines: readonly string[],
		start_line: number,
		first_line: string,
	): PythonAssignmentExpression {
		const collected_lines = [first_line];
		let balance = this.group_balance(first_line);
		let next_line_index = start_line;
		while (balance > 0 && next_line_index + 1 < lines.length) {
			next_line_index += 1;
			const line = lines[next_line_index] ?? "";
			collected_lines.push(line);
			balance += this.group_balance(line);
		}
		return { value: collected_lines.join("\n") };
	}

	/** Responsibilities: _Python grouping balance_. **/
	private group_balance(line: string): number {
		const openings = line.match(/[([{]/g) ?? [];
		const closings = line.match(/[)\]}]/g) ?? [];
		return openings.length - closings.length;
	}

	/** Responsibilities: _static assignment index initialization_. **/
	public constructor() {
		this._assignment_cache = new Map();
	}

	/** Responsibilities: _static assignment lookup_. **/
	public static_assignment_expression(query: PythonStaticAssignmentQuery): PythonResolvedText {
		let source_cache = this._assignment_cache.get(query.source_text);
		if (source_cache === undefined) {
			source_cache = new Map();
			this._assignment_cache.set(query.source_text, source_cache);
		}
		const cached = source_cache.get(query.name);
		if (cached !== undefined) {
			return cached;
		}
		const result = this.search_assignment(query.name, query.source_text);
		source_cache.set(query.name, result);
		return result;
	}

	/** Responsibilities: _assignment alias name_. **/
	public assignment_alias(value: string): string {
		const alias_match = /^\s*([A-Za-z_]\w*)\s*$/.exec(value);
		if (alias_match === null) {
			return "";
		}
		return alias_match[1] ?? "";
	}
}
