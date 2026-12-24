import type { ModuleApiDiagnosticGroup, ModuleNameResolution } from "src/core/lint-analysis/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { RULE_IDS } from "src/linting/constants";
import { ViolationValue } from "src/model/violation_value";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _module API message parsing_, _diagnostic grouping_. **/
export class ModuleApiDiagnosticAggregator {
	private readonly _module_pattern: RegExp;
	private readonly _groups: Map<string, ModuleApiDiagnosticGroup>;
	private readonly _remaining: ViolationContract[];

	/** Responsibilities: _module name extraction_. **/
	private message_module_name(message: string): ModuleNameResolution {
		const json_adapter = new NodeRuntimeAdapter();
		const match = this._module_pattern.exec(message);
		if (match === null) {
			return { matched: false, name: "" };
		}
		const encoded_name = match[1];
		if (encoded_name === undefined) {
			return { matched: false, name: "" };
		}
		const module_name: unknown = json_adapter.decode(encoded_name);
		if (typeof module_name !== "string") {
			return { matched: false, name: "" };
		}
		return { matched: true, name: module_name };
	}

	/** Responsibilities: _module name extraction_. **/
	private module_name(rule_id: string, message: string): ModuleNameResolution {
		if (rule_id !== RULE_IDS.module_api_adapter_protocol) {
			return { matched: false, name: "" };
		}
		return this.message_module_name(message);
	}

	/** Responsibilities: _module violation grouping_. **/
	private append_module_group(violation: ViolationContract): boolean {
		const resolution = this.module_name(violation.rule_id(), violation.message());
		if (!resolution.matched) {
			return false;
		}
		const module_name = resolution.name;
		const location = `${violation.file()}:${violation.line()}`;
		const group = this._groups.get(module_name);
		if (group === undefined) {
			this._groups.set(module_name, { first: violation, locations: new Set([location]) });
			return true;
		}
		group.locations.add(location);
		return true;
	}

	/** Responsibilities: _module API diagnostic construction_. **/
	private module_diagnostic(module_name: string, group: ModuleApiDiagnosticGroup): ViolationContract {
		const json_adapter = new NodeRuntimeAdapter();
		const locations = [...group.locations];
		locations.sort();
		const location_list = locations.map((location) => `- \`${location.replaceAll("|", "\\|")}\``).join("\n");
		return new ViolationValue({
			file: group.first.file(),
			line: group.first.line(),
			message: group.first.message(),
			hint: `Create one adapter for API ${json_adapter.encode(module_name)} and inject it at every listed location. Replace direct module/API access at:\n${location_list}\nKeep direct access inside the shared adapter; do not create one adapter per call site.`,
			rule_id: group.first.rule_id(),
			scope_category: group.first.scope_category(),
		});
	}

	/** Responsibilities: _module API diagnostic collection_. **/
	private module_diagnostics(): ViolationContract[] {
		const diagnostics: ViolationContract[] = [];
		for (const [module_name, group] of this._groups) {
			diagnostics.push(this.module_diagnostic(module_name, group));
		}
		return diagnostics;
	}

	/** Responsibilities: _diagnostic aggregator lifecycle_. **/
	public constructor() {
		this._module_pattern =
			/^(?:calls imported from module|calls or references to API) ("(?:[^"\\]|\\.)*") must go through/u;
		this._groups = new Map<string, ModuleApiDiagnosticGroup>();
		this._remaining = [];
	}

	/** Responsibilities: _violation collection_. **/
	public append(violation: ViolationContract): void {
		if (!this.append_module_group(violation)) {
			this._remaining.push(violation);
		}
	}

	/** Responsibilities: _aggregated diagnostic output_. **/
	public result(): ViolationContract[] {
		return [...this._remaining, ...this.module_diagnostics()];
	}
}
