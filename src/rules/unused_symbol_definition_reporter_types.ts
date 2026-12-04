import type { UnusedSymbolReferenceIndexContract } from "src/contracts/protocols/global_analysis_protocols";
import type { UnusedSymbolDefinition, UnusedSymbolKind } from "src/core/types";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _unused symbol report dependencies_. **/
export type UnusedSymbolDefinitionReporterOptions = {
	readonly violations: ViolationContract[];
	readonly definition: UnusedSymbolDefinition;
	readonly production_index: UnusedSymbolReferenceIndexContract;
	readonly test_reference_index: UnusedSymbolReferenceIndexContract;
	readonly rules: ReadonlyMap<UnusedSymbolKind, RuleContract>;
	readonly test_only_rule: RuleContract;
};
