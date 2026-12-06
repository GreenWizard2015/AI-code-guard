import type { LintSourceRecordData } from "src/source_types";
import type { RuleContextContract } from "src/types";
import type { TypeScriptPrecomputedRuleResultsStateContract } from "src/typescript_analysis_protocols";

export type ReadyRuleContextInput = {
	readonly source: LintSourceRecordData;
	readonly results: TypeScriptPrecomputedRuleResultsStateContract;
};
export type ReadyRuleActivation = {
	readonly value: boolean;
	readonly naming: boolean;
};

export type ReadyRuleApplication = {
	readonly source: LintSourceRecordData;
	readonly context: RuleContextContract;
	readonly activation: ReadyRuleActivation;
};
