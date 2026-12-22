import type { CallablePrefixRule } from "src/analysis/callable_metrics/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { LintFileNameContract } from "src/project_protocols";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { AstCallableSignature } from "src/types";
import type { AstCallableIdentity } from "src/types";
import { RuleParameterName } from "src/types";

/** Responsibilities: _result name rules_, _command name rules_. **/
export class CallableNamingVerbRules {
	private readonly _file_name: LintFileNameContract;
	private readonly _identity: AstCallableIdentity;
	private readonly _signature: AstCallableSignature;
	private readonly _violations: ViolationContract[];
	private readonly _result_rules: readonly CallablePrefixRule[];
	private readonly _command_rules: readonly CallablePrefixRule[];
	private readonly _boolean_rules: readonly CallablePrefixRule[];
	private readonly _set_rule: RuleContract;

	/** Responsibilities: _verb prefix matching_. **/
	private starts_with(prefixes: readonly string[]): boolean {
		for (const prefix of prefixes) {
			if (!this._identity.name.startsWith(prefix)) {
				continue;
			}
			const boundary = this._identity.name.slice(prefix.length, prefix.length + 1);
			if (boundary.length === 0 || boundary === "_" || /^\p{Lu}$/u.test(boundary)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _matching callable name violation_. **/
	private append_matching_rule(rules: readonly CallablePrefixRule[]): void {
		for (const group of rules) {
			if (this.starts_with(group.prefixes)) {
				this.append_rule(group.rule);
				return;
			}
		}
	}

	/** Responsibilities: _callable name violation emission_. **/
	private append_rule(rule: RuleContract): void {
		this._violations.push(
			rule.parameterized_violation(
				this._file_name.value(),
				this._identity.start + 1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Name, this._identity.name]])),
			),
		);
	}

	/** Responsibilities: _setter name rule_. **/
	private append_set_rule(): void {
		if (this.starts_with(["set"])) {
			this.append_rule(this._set_rule);
		}
	}

	/** Responsibilities: _verb naming rule initialization_. **/
	public constructor(
		file_name: LintFileNameContract,
		identity: AstCallableIdentity,
		signature: AstCallableSignature,
		violations: ViolationContract[],
	) {
		this._file_name = file_name;
		this._identity = identity;
		this._signature = signature;
		this._violations = violations;
		this._set_rule = new DiagnosticRule("method-set-name");
		this._result_rules = [
			{ prefixes: ["get"], rule: new DiagnosticRule("method-get-name") },
			{ prefixes: ["find", "fetch", "lookup"], rule: new DiagnosticRule("method-find-fetch-lookup-name") },
			{ prefixes: ["load", "read", "open"], rule: new DiagnosticRule("method-load-read-open-name") },
			{ prefixes: ["calculate", "compute"], rule: new DiagnosticRule("method-calculate-compute-name") },
			{ prefixes: ["create", "build", "generate"], rule: new DiagnosticRule("method-create-build-generate-name") },
			{ prefixes: ["parse", "convert", "transform"], rule: new DiagnosticRule("method-parse-convert-transform-name") },
		];
		this._command_rules = [
			{ prefixes: ["process"], rule: new DiagnosticRule("method-process-name") },
			{ prefixes: ["handle"], rule: new DiagnosticRule("method-handle-name") },
			{ prefixes: ["execute", "perform", "do"], rule: new DiagnosticRule("method-execute-perform-do-name") },
		];
		this._boolean_rules = [
			{ prefixes: ["is"], rule: new DiagnosticRule("boolean-is-name") },
			{ prefixes: ["exists"], rule: new DiagnosticRule("boolean-exists-name") },
			{ prefixes: ["equals"], rule: new DiagnosticRule("boolean-equals-name") },
			{ prefixes: ["has", "can"], rule: new DiagnosticRule("boolean-has-can-name") },
		];
	}

	/** Responsibilities: _verb rule application_. **/
	public append_command_rules(): void {
		this.append_set_rule();
		this.append_matching_rule(this._command_rules);
	}

	/** Responsibilities: _non-boolean result name rules_. **/
	public append_result_rules(): void {
		if (["boolean", "bool", "void", "None", "NoneType"].includes(this._signature.return_type)) {
			return;
		}
		if (this._identity.name === "build" && this._identity.owner.endsWith("Registry")) {
			return;
		}
		this.append_matching_rule(this._result_rules);
	}

	/** Responsibilities: _boolean result name rules_. **/
	public append_boolean_rules(): void {
		if (this._signature.return_type !== "boolean" && this._signature.return_type !== "bool") {
			return;
		}
		this.append_matching_rule(this._boolean_rules);
	}
}
