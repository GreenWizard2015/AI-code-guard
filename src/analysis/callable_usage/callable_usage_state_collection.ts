import { CallableUsageDeclarations } from "src/analysis/callable_usage/callable_usage_declarations";
import { CallableSourceAnalysis } from "src/analysis/callable_usage/callable_source_analysis";
import type {
	CallableOwnershipIndexes,
	CallableUsageAnalysisState,
	CallableUsageCollectorState,
	CallableUsageStateCollectionOptions,
} from "src/contracts/types/composition_types";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { CallableMethodCounts } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/callable_method_counts";
import { CallableUsageIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/callable_usage_index";
import { MethodFileIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/method_file_index";
import { CallableUsageReferences } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/callable_usage_references";
import { CallableOwnership } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/callable_ownership";
import { OwnerReferenceIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/owner_reference_index";
import type { CallableDefinition, ParsedFile } from "src/analysis/metrics/types";
import type { AstClassNode } from "src/types";
import type { CallableMethodCountsContract } from "src/shared_services_protocols";

/** Responsibilities: _callable ownership indexes_, _callable usage state_. **/
export class CallableUsageStateCollection {
	private readonly _production_files: ParsedFile[];
	private readonly _test_files: ParsedFile[];
	private readonly _definitions: CallableDefinition[];

	/** Responsibilities: _callable ownership lookup indexes_. **/
	private ownership_indexes(parsed_files: readonly ParsedFile[]): CallableOwnershipIndexes {
		const by_file = new Map<string, ParsedFile>();
		const by_absolute_file = new Map<string, ParsedFile>();
		const classes_by_file = new Map<string, ReadonlyMap<string, AstClassNode>>();
		for (const file of parsed_files) {
			by_file.set(file.file, file);
			by_absolute_file.set(file.absolute_file, file);
			const source_analysis = new CallableSourceAnalysis(file);
			classes_by_file.set(file.file, source_analysis.class_index());
		}
		return { by_file, by_absolute_file, classes_by_file };
	}

	/** Responsibilities: _method count aggregation_. **/
	private method_counts(): CallableMethodCountsContract {
		const counts = new CallableMethodCounts();
		for (const definition of this._definitions) {
			counts.append(definition);
		}
		return counts;
	}

	/** Responsibilities: _callable usage state initialization_. **/
	public constructor(options: CallableUsageStateCollectionOptions) {
		this._production_files = options.production_files;
		this._test_files = options.test_files;
		this._definitions = options.definitions;
	}

	/** Responsibilities: _callable analysis state construction_. **/
	public analysis_state(): CallableUsageAnalysisState {
		const ownership = new CallableOwnership(this._production_files, this.ownership_indexes(this._production_files));
		const references = new CallableUsageReferences(
			new SourceReferenceIndex<string>(),
			new OwnerReferenceIndex(),
			new MethodFileIndex(),
		);
		const index = new CallableUsageIndex(new CallableUsageDeclarations(), references);
		index.append_files(this._production_files, this._test_files);
		const indexed = index.state(this._definitions);
		return {
			...indexed,
			external_methods: ownership.external_methods(this._definitions),
			ownership: ownership.ownership_resolver(indexed.project_types, indexed.class_nodes),
		};
	}

	/** Responsibilities: _collector state assembly_. **/
	public collector_state(analysis: CallableUsageAnalysisState): CallableUsageCollectorState {
		return {
			production_files: this._production_files,
			definitions: this._definitions,
			method_counts: this.method_counts(),
			project_types: analysis.project_types,
			class_nodes: analysis.class_nodes,
			reference_index: analysis.reference_index,
			references_by_file: analysis.references_by_file,
			matcher_indexes: analysis.matcher_indexes,
			external_methods: analysis.external_methods,
			ownership: analysis.ownership,
		};
	}
}
