import type { RuleContract } from "src/reporting_protocols";

/** Responsibilities: _callable name prefix rule_. **/
export type CallablePrefixRule = { prefixes: readonly string[]; rule: RuleContract };
