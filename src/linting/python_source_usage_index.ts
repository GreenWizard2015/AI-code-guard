import type { PythonTypeCheckingLine, PythonUsageLine } from "src/linting/types";

/** Responsibilities: _Python source usage indexing_, _name count lookup_. **/
export class PythonSourceUsageIndex {
	private readonly _usage_counts: Map<string, number>;

	/** Responsibilities: _active type-checking block indentation_. **/
	private type_checking_indent(context: PythonTypeCheckingLine): number {
		const indentation = context.line.length - context.line.trimStart().length;
		let active_indent = context.current_indent;
		if (active_indent >= 0 && context.line.trim().length > 0 && indentation <= active_indent) {
			active_indent = -1;
		}
		if (/^\s*if\s+(?:\w+\.)?TYPE_CHECKING\s*:\s*(?:#.*)?$/u.test(context.line)) {
			return indentation;
		}
		return active_indent;
	}

	/** Responsibilities: _Python source usage names_. **/
	private usage_names(line_state: PythonUsageLine): string[] {
		const { line, active_indent } = line_state;
		if (active_indent >= 0 || /^\s*(?:from\s+\S+\s+import|import\s+|#)/u.test(line)) {
			return [];
		}
		return line.match(/[A-Za-z_]\w*/g) ?? [];
	}

	/** Responsibilities: _source usage state initialization_. **/
	public constructor(usage_counts: Map<string, number>) {
		this._usage_counts = usage_counts;
	}

	/** Responsibilities: _Python source line indexing_. **/
	public append(source_lines: readonly string[]): void {
		let type_checking_indent = -1;
		for (const line of source_lines) {
			const type_checking_line = { line, current_indent: type_checking_indent };
			type_checking_indent = this.type_checking_indent(type_checking_line);
			const line_state = { line, active_indent: type_checking_indent };
			for (const name of this.usage_names(line_state)) {
				let count = this._usage_counts.get(name);
				if (count === undefined) {
					count = 0;
				}
				this._usage_counts.set(name, count + 1);
			}
		}
	}

	/** Responsibilities: _name usage lookup_. **/
	public usage_count(name: string): number {
		const count = this._usage_counts.get(name);
		if (count === undefined) {
			return 0;
		}
		return count;
	}
}
