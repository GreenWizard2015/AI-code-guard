import { CallableNamingCompoundRules } from "src/analysis/callable_metrics/callable_naming_compound_rules";
import { CallableNamingVerbRules } from "src/analysis/callable_metrics/callable_naming_verb_rules";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { LintFileNameContract } from "src/project_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { AstCallableNode, AstCallableSignature } from "src/types";
import type { AstCallableIdentity } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _callable naming orchestration_, _boolean flag analysis_. **/
export class CallableNamingAnalysis {
	private readonly _file_name: LintFileNameContract;
	private readonly _identity: AstCallableIdentity;
	private readonly _signature: AstCallableSignature;
	private readonly _violations: ViolationContract[];
	private readonly _verb_rules: CallableNamingVerbRules;
	private readonly _compound_rules: CallableNamingCompoundRules;
	private readonly _flag_parameter_rule: DiagnosticRule;

	/** Responsibilities: _private callable naming_. **/
	private append_private_node(): void {
		if (!this._file_name.value().endsWith(".py") || !this._identity.name.startsWith("_")) {
			return;
		}
		if (this._identity.name.startsWith("__") && this._identity.name.endsWith("__")) {
			return;
		}
		this._compound_rules.append_conjunction_rule();
		this._compound_rules.append_long_name();
	}

	/** Responsibilities: _callable naming initialization_. **/
	public constructor(file_name: LintFileNameContract, callable: AstCallableNode, violations: ViolationContract[]) {
		this._file_name = file_name;
		this._identity = callable.identity;
		this._signature = callable.signature;
		this._violations = violations;
		this._verb_rules = new CallableNamingVerbRules(file_name, callable.identity, callable.signature, violations);
		this._compound_rules = new CallableNamingCompoundRules(file_name, callable.identity, violations);
		this._flag_parameter_rule = new DiagnosticRule("boolean-flag-parameter");
	}

	/** Responsibilities: _callable naming rule application_. **/
	public append(): void {
		if (this._identity.name.startsWith("test_")) {
			return;
		}
		if (this._identity.owner === "" || this._identity.visibility !== "public") {
			this.append_private_node();
			return;
		}
		this._verb_rules.append_result_rules();
		this._verb_rules.append_command_rules();
		this._verb_rules.append_boolean_rules();
		this._compound_rules.append_conjunction_rule();
		this._compound_rules.append_long_name();
	}

	/** Responsibilities: _boolean flag rule application_. **/
	public append_flag_parameter(): void {
		const count = this._signature.typed_arguments.filter(
			(argument) => argument.type === "boolean" || argument.type === "bool",
		).length;
		if (count < 2) {
			return;
		}
		this._violations.push(
			this._flag_parameter_rule.parameterized_violation(
				this._file_name.value(),
				this._identity.start + 1,
				new RuleParameters(
					new Map<RuleParameterName, string>([
						[RuleParameterName.Name, this._identity.name],
						[RuleParameterName.Count, String(count)],
					]),
				),
			),
		);
	}
}
