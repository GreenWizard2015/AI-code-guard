export type TypeScriptViolationSnapshot = {
	file: string;
	line: number;
	message: string;
	rule_id: string;
	priority: number;
};

export type RuleCaptureCoverage = { total: number; captured: number };
export type ReadyRuleCaptureCoverage = { value: RuleCaptureCoverage; naming: RuleCaptureCoverage };
