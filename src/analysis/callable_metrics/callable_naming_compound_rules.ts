import { MAX_CAMEL_WORDS } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { LintFileNameContract } from "src/project_protocols";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { AstCallableIdentity } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _compound name rules_, _long name limits_. **/
export class CallableNamingCompoundRules {
	private readonly _file_name: LintFileNameContract;
	private readonly _identity: AstCallableIdentity;
	private readonly _violations: ViolationContract[];
	private readonly _and_rule: RuleContract;
	private readonly _long_rule: RuleContract;

	/** Responsibilities: _callable word count_. **/
	private method_words(): number {
		const symbol_name = this._identity.name;
		if (symbol_name.startsWith("__") && symbol_name.endsWith("__")) {
			return 0;
		}
		let normalized_name = symbol_name;
		if (normalized_name.startsWith("_")) {
			normalized_name = normalized_name.slice(1);
		}
		if (normalized_name.includes("_")) {
			return normalized_name.split("_").filter((word) => word.length > 0).length;
		}
		const tokens = normalized_name.match(/\p{Lu}+(?=\p{Lu}\p{Ll}|$)|\p{Lu}\p{Ll}*|\p{Ll}+|\d+/gu);
		if (tokens === null) {
			return 0;
		}
		return tokens.length;
	}

	/** Responsibilities: _compound callable diagnostic emission_. **/
	private append_rule(rule: RuleContract): void {
		this._violations.push(
			rule.parameterized_violation(
				this._file_name.value(),
				this._identity.start + 1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, this._identity.name]])),
			),
		);
	}

	/** Responsibilities: _compound naming rule initialization_. **/
	public constructor(file_name: LintFileNameContract, identity: AstCallableIdentity, violations: ViolationContract[]) {
		this._file_name = file_name;
		this._identity = identity;
		this._violations = violations;
		this._and_rule = new DiagnosticRule("method-and-name");
		this._long_rule = new DiagnosticRule("method-long-name");
	}

	/** Responsibilities: _compound callable diagnostics_. **/
	public append_conjunction_rule(): void {
		if (this._identity.name.includes("_and_") || /[a-z]And[A-Z]/u.test(this._identity.name)) {
			this.append_rule(this._and_rule);
		}
	}

	/** Responsibilities: _long callable name diagnostics_. **/
	public append_long_name(): void {
		if (this.method_words() > MAX_CAMEL_WORDS) {
			this.append_rule(this._long_rule);
		}
	}
}
