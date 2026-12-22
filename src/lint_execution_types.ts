import type { UnusedSymbolReferenceIndexContract } from "src/contracts/protocols/global_analysis_protocols";
import type {
	FileRemainingTextRulesContract,
	FunctionPlacementRulesContract,
	ImportFanOutContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { UnusedSymbolDefinition, UnusedSymbolKind } from "src/core/unused_symbol_types";
import type { RemainingViolationOptions } from "src/model_types";
import type { LintInputFiles } from "src/project_analysis_types";
import type { RuleContract, ViolationContract } from "src/reporting_protocols";
import type { CodingRuleLinterContract, LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _remaining violation dependencies_. **/
export type FileRemainingViolationDependencies = {
	import_fan_out: ImportFanOutContract;
	function_placement_rules: FunctionPlacementRulesContract;
	text_rules: FileRemainingTextRulesContract;
	coding_rule_linter: CodingRuleLinterContract;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _remaining violation execution context_. **/
export type FileRemainingViolationContext = {
	options: RemainingViolationOptions;
	dependencies: FileRemainingViolationDependencies;
	entry_point: boolean;
};

/** Responsibilities: _lint source filter settings_. **/
export type LintReportSourceFilters = {
	check_source_filters: boolean;
	apply_source_filters: boolean;
};

/** Responsibilities: _lint report inputs_. **/
export type LintReportOptions = {
	repo_root: string;
	ignored_directories: readonly string[];
	stage_timer: LintStageTimerContract;
	inputs: LintInputFiles;
	source_texts: ReadonlyMap<string, string>;
	configuration_snapshot_complete: boolean;
	entry_files: readonly string[];
	project_analysis_enabled: boolean;
	source_filters: LintReportSourceFilters;
	cache_miss_usage: number;
};

export type FilterDifferenceKind = "filtered-only" | "unfiltered-only";
export type FilterCheckStateKind = "skipped" | "completed";

export type FilterCheckStateValue = {
	readonly kind: FilterCheckStateKind;
	readonly differences: readonly SourceFilterDiagnosticDifference[];
	readonly files_checked: number;
};

/** Responsibilities: _source-filter status_, _diagnostic difference details_. **/
export interface FilterCheckStateContract {
	value(): FilterCheckStateValue;
}

export type SourceFilterDiagnosticDifference = {
	readonly kind: FilterDifferenceKind;
	readonly violation: ViolationContract;
};

export type SourceFilterDiagnosticOutput = {
	readonly summary: string;
	readonly details: readonly string[];
	readonly error: boolean;
};

/** Responsibilities: _lint execution modes_. **/
export enum LintReportMode {
	PROJECT = 0,
	IN_MEMORY_PROJECT = 1,
}

/** Responsibilities: _unused-symbol reporting dependencies_. **/
export type UnusedSymbolDefinitionReporterOptions = {
	readonly violations: ViolationContract[];
	readonly definition: UnusedSymbolDefinition;
	readonly production_index: UnusedSymbolReferenceIndexContract;
	readonly test_reference_index: UnusedSymbolReferenceIndexContract;
	readonly rules: ReadonlyMap<UnusedSymbolKind, RuleContract>;
	readonly test_only_rule: RuleContract;
};
