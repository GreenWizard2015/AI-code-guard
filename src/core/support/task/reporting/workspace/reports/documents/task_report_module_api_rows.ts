import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { RULE_IDS } from "src/linting/constants";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _module API violation grouping_, _repair location rendering_. **/
export class TaskReportModuleApiRows {
	private readonly _violations: readonly ViolationContract[];
	private readonly _module_pattern: RegExp;

	/** Responsibilities: _module name extraction_. **/
	private module_name(message: string): string {
		const json_adapter = new NodeRuntimeAdapter();
		const match = this._module_pattern.exec(message);
		if (match === null) {
			return "";
		}
		const encoded_name = match[1];
		if (encoded_name === undefined) {
			return "";
		}
		const decoded_name: unknown = json_adapter.decode(encoded_name);
		if (typeof decoded_name !== "string") {
			return "";
		}
		return decoded_name;
	}

	/** Responsibilities: _module violation grouping_. **/
	private append_module_group(groups: Map<string, ViolationContract[]>, violation: ViolationContract): void {
		if (!violation.rule_id().startsWith(RULE_IDS.module_api_adapter_protocol)) {
			return;
		}
		const module_name = this.module_name(violation.message());
		if (module_name.length === 0) {
			return;
		}
		const group = groups.get(module_name) ?? [];
		group.push(violation);
		groups.set(module_name, group);
	}

	/** Responsibilities: _module violation grouping_. **/
	private module_groups(): Map<string, ViolationContract[]> {
		const groups = new Map<string, ViolationContract[]>();
		for (const violation of this._violations) {
			this.append_module_group(groups, violation);
		}
		return groups;
	}

	/** Responsibilities: _repair hint locations_. **/
	private module_hint_locations(hint: string): string[] {
		const details = /Replace direct module\/API (?:calls|access) at:\n((?:- .+\n?)+)/u.exec(hint);
		if (details === null) {
			return [];
		}
		const detail_lines = details[1];
		if (detail_lines === undefined) {
			return [];
		}
		return detail_lines
			.split("\n")
			.filter((line) => line.length > 0)
			.map((line) => line.slice(2));
	}

	/** Responsibilities: _repair location accumulation_. **/
	private append_module_locations(locations: Set<string>, violation: ViolationContract): void {
		const fallback_location = `\`${violation.file().replaceAll("|", "\\|")}:${violation.line()}\``;
		const parsed_locations = this.module_hint_locations(violation.hint());
		if (parsed_locations.length === 0) {
			locations.add(fallback_location);
			return;
		}
		for (const location of parsed_locations) {
			locations.add(location);
		}
	}

	/** Responsibilities: _module repair locations_. **/
	private module_locations(violations: readonly ViolationContract[]): string[] {
		const locations = new Set<string>();
		for (const violation of violations) {
			this.append_module_locations(locations, violation);
		}
		const sorted_locations = [...locations];
		sorted_locations.sort();
		return sorted_locations;
	}

	/** Responsibilities: _module repair row_. **/
	private module_row(module_name: string, violations: readonly ViolationContract[]): string {
		const safe_module_name = module_name.replaceAll("|", "\\|");
		const locations = this.module_locations(violations).join(", ");
		return `| \`${safe_module_name}\` | 1 | ${locations} |`;
	}

	/** Responsibilities: _report violations ownership_. **/
	public constructor(violations: readonly ViolationContract[]) {
		this._violations = violations;
		this._module_pattern =
			/^(?:calls imported from module|calls or references to API) ("(?:[^"\\]|\\.)*") must go through/u;
	}

	/** Responsibilities: _imported module names_. **/
	public module_names(): string[] {
		const groups = this.module_groups();
		const modules = [...groups.keys()];
		modules.sort((left, right) => left.localeCompare(right));
		return modules;
	}

	/** Responsibilities: _imported module diagnostic grouping_. **/
	public rows(): string[] {
		const groups = this.module_groups();
		const rows: string[] = [];
		for (const module_name of this.module_names()) {
			const violations = groups.get(module_name);
			if (violations === undefined) {
				continue;
			}
			rows.push(this.module_row(module_name, violations));
		}
		return rows;
	}
}
