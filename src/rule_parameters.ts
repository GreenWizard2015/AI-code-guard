import type { RuleParametersContract } from "src/type_script_reference_protocols";
import { RuleParameterName } from "src/types";

/** Responsibilities: _finite diagnostic parameter storage_, _message parameter lookup_. **/
export class RuleParameters implements RuleParametersContract {
	private readonly _parameters: ReadonlyMap<RuleParameterName, string>;

	/** Responsibilities: _unknown parameter rejection_. **/
	private validate_keys(): void {
		for (const name of this._parameters.keys()) {
			this.parameter_name(name);
		}
	}

	/** Responsibilities: _template parameter domain lookup_. **/
	private parameter_name(name: string): RuleParameterName {
		for (const parameter_name of Object.values(RuleParameterName)) {
			if (parameter_name === name) {
				return parameter_name;
			}
		}
		throw new Error(`Unknown rule template parameter "${name}".`);
	}

	/** Responsibilities: _finite sparse parameter assignment_. **/
	public constructor(parameters: ReadonlyMap<RuleParameterName, string>) {
		this._parameters = new Map(parameters);
	}

	/** Responsibilities: _diagnostic parameter lookup_, _missing parameter failure_. **/
	public value(name: RuleParameterName, rule_id: string): string {
		const value = this._parameters.get(name);
		if (value === undefined) {
			throw new Error(`Rule "${rule_id}" is missing message parameter "${name}".`);
		}
		return value;
	}

	/** Responsibilities: _message template parameter expansion_, _runtime key validation_. **/
	public render(template: string, rule_id: string): string {
		this.validate_keys();
		let rendered = template;
		for (const match of template.matchAll(/\{([a-zA-Z0-9_]+)\}/gu)) {
			const name = match[1];
			if (name === undefined) {
				continue;
			}
			const parameter_name = this.parameter_name(name);
			rendered = rendered.replace(match[0], this.value(parameter_name, rule_id));
		}
		return rendered;
	}
}
