import type {
	CallableUsageDeclarationsContract,
	CallableUsageReferencesContract,
} from "src/contracts/protocols/global_analysis_protocols";
import type {
	CallableUsageDefinition,
	CallableUsageFile,
	CallableUsageIndexState,
	CallableUsageReferenceSnapshot,
	MatcherClassIndexes,
	MatcherIndexes,
	MethodOwnerIndexes,
} from "src/contracts/types/callable_usage_types";
import { MethodOwnerIndex } from "src/linting/orchestration/runtime/global-analysis/callable-usage/indexing/references/method_owner_index";

/** Responsibilities: _declaration catalog_, _reference catalog_. **/
export class CallableUsageIndex {
	private readonly _declarations: CallableUsageDeclarationsContract;
	private readonly _references: CallableUsageReferencesContract;

	/** Responsibilities: _matcher index collection_, _owner method records_. **/
	private matcher_indexes(
		owner_indexes: MethodOwnerIndexes,
		class_indexes: MatcherClassIndexes,
		references: CallableUsageReferenceSnapshot,
	): MatcherIndexes {
		return {
			classes: class_indexes.classes,
			protocol_names: class_indexes.protocol_names,
			methods_by_owner: owner_indexes.methods_by_owner,
			method_owner_counts: owner_indexes.method_owner_counts,
			files_by_name: references.files_by_name,
			contract_method_files: references.contract_method_files,
			method_owner_references: references.method_owner_references,
		};
	}

	/** Responsibilities: _callable usage index initialization_. **/
	public constructor(declarations: CallableUsageDeclarationsContract, references: CallableUsageReferencesContract) {
		this._declarations = declarations;
		this._references = references;
	}

	/** Responsibilities: _callable index output_, _definition matcher data_. **/
	public state(definitions: readonly CallableUsageDefinition[]): CallableUsageIndexState {
		const project_types = this._declarations.project_types();
		const class_nodes = this._declarations.class_nodes();
		const class_indexes = this._declarations.matcher_classes();
		this._references.append_implementations(definitions);
		const reference_snapshot = this._references.snapshot(class_indexes.protocol_names);
		const owner_index = new MethodOwnerIndex();
		owner_index.append(definitions);
		const matcher_indexes = this.matcher_indexes(owner_index.indexes(), class_indexes, reference_snapshot);
		return {
			project_types,
			class_nodes,
			matcher_indexes,
			reference_index: reference_snapshot.reference_index,
			references_by_file: reference_snapshot.references_by_file,
		};
	}

	/** Responsibilities: _source references_, _production declarations_. **/
	public append_files(production_files: readonly CallableUsageFile[], test_files: readonly CallableUsageFile[]): void {
		for (const file of production_files) {
			this._references.append_file(file);
			this._declarations.append(file);
		}
		for (const file of test_files) {
			this._references.append_file(file);
		}
	}
}
