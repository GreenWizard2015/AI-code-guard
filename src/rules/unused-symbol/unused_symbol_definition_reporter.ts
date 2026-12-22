import { PUBLIC_FIELD_KIND } from "src/constants";
import type { UnusedSymbolReferenceIndexContract } from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolDefinition, UnusedSymbolKind } from "src/core/unused_symbol_types";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import { RuleParameterName } from "src/types";
import { RuleParameters } from "src/rule_parameters";
import type { UnusedSymbolDefinitionReporterOptions } from "src/lint_execution_types";

/** Responsibilities: _unused definition diagnostics_, _test-only public field reporting_. **/
export class UnusedSymbolDefinitionReporter {
	private readonly _violations: ViolationContract[];
	private readonly _definition: UnusedSymbolDefinition;
	private readonly _production_index: UnusedSymbolReferenceIndexContract;
	private readonly _test_reference_index: UnusedSymbolReferenceIndexContract;
	private readonly _rules: ReadonlyMap<UnusedSymbolKind, RuleContract>;
	private readonly _test_only_rule: RuleContract;

	/** Responsibilities: _definition reporting state_. **/
	public constructor(options: UnusedSymbolDefinitionReporterOptions) {
		this._violations = options.violations;
		this._definition = options.definition;
		this._production_index = options.production_index;
		this._test_reference_index = options.test_reference_index;
		this._rules = options.rules;
		this._test_only_rule = options.test_only_rule;
	}

	/** Responsibilities: _unused symbol rule selection_. **/
	public append(): void {
		if (this._production_index.usage_present(this._definition)) {
			return;
		}
		if (this.append_test_field()) {
			return;
		}
		const rule = this._rules.get(this._definition.kind);
		if (rule === undefined) {
			return;
		}
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([[RuleParameterName.Name, this._definition.name]]),
		);
		this._violations.push(rule.parameterized_violation(this._definition.file, this._definition.line, parameters));
	}

	/** Responsibilities: _test field reporting_. **/
	public append_test_field(): boolean {
		if (this._definition.kind !== PUBLIC_FIELD_KIND) {
			return false;
		}
		if (!this._test_reference_index.usage_present(this._definition)) {
			return false;
		}
		const parameters = new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Kind, PUBLIC_FIELD_KIND],
				[RuleParameterName.Label, `${this._definition.owner}.${this._definition.name}`],
			]),
		);
		this._violations.push(
			this._test_only_rule.parameterized_violation(this._definition.file, this._definition.line, parameters),
		);
		return true;
	}
}
