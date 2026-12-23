import type { CallableClassIndex, ParsedFile } from "src/analysis/metrics/types";
import type {
	CallableConcreteDescendantIndexContract,
	CallableOwnershipMatchGraphContract,
	CallableSourceIdentityGraphContract,
	CallableSymbolIndexContract,
} from "src/analysis_protocols";
import type { StringReadonlySetMap, StringSetMap } from "src/analysis_types";
import { CallableOwnershipMatch } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/callable_ownership_match";
import type {
	CallableOwnershipGraphState,
	CallableOwnershipMatchOptions,
} from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/types";
import type { CallableOwnershipRequest } from "src/types";

/** Responsibilities: _callable graph indexes_, _callable ownership resolution_. **/
export class CallableOwnershipGraph implements CallableOwnershipMatchGraphContract {
	private readonly _class_nodes: CallableClassIndex;
	private readonly _files_by_path: Map<string, ParsedFile>;
	private readonly _symbols: CallableSymbolIndexContract;
	private readonly _identities: CallableSourceIdentityGraphContract;
	private readonly _type_names_cache: StringSetMap;
	private readonly _type_members_cache: StringReadonlySetMap;
	private readonly _concrete_descendant_index: CallableConcreteDescendantIndexContract;

	/** Responsibilities: _related class identity selection_. **/
	private related_class_identities(
		visible_identities: readonly string[],
		definition_identity: string,
	): readonly string[] {
		return visible_identities.filter((identity) => {
			const is_ancestor = this._identities.class_ancestors(identity).has(definition_identity);
			if (is_ancestor) {
				return true;
			}
			return this._identities.class_ancestors(definition_identity).has(identity);
		});
	}

	/** Responsibilities: _candidate class identity lookup_. **/
	private candidate_class_identities(candidate_request: CallableOwnershipRequest): readonly string[] {
		const visible_identities = this._identities.class_identities(
			candidate_request.owner,
			candidate_request.source_file,
		);
		const definition_identity = `${candidate_request.definition_file}::${candidate_request.class_node.identity.name}`;
		if (visible_identities.length === 0) {
			if (candidate_request.owner === candidate_request.class_node.identity.name) {
				return [definition_identity];
			}
			return [];
		}
		const target_file = this.canonical_file(candidate_request.reference.target_file);
		return this.related_candidates(visible_identities, target_file, definition_identity);
	}

	/** Responsibilities: _candidate class identity selection_. **/
	private related_candidates(
		visible_identities: readonly string[],
		target_file: string,
		definition_identity: string,
	): readonly string[] {
		const target_prefix = `${target_file}::`;
		const target_identities = visible_identities.filter((identity) => identity.startsWith(target_prefix));
		if (target_identities.length > 0) {
			return target_identities;
		}
		const related_identities = this.related_class_identities(visible_identities, definition_identity);
		if (related_identities.length > 0) {
			return related_identities;
		}
		return visible_identities;
	}

	/** Responsibilities: _source file path resolution_. **/
	private canonical_file(file: string): string {
		const parsed_file = this._files_by_path.get(file);
		if (parsed_file !== undefined) {
			return parsed_file.file;
		}
		return file;
	}

	/** Responsibilities: _candidate callable ownership_. **/
	private match_candidate(ownership_request: CallableOwnershipRequest, candidate_class_identity: string): boolean {
		const candidate_class_node = this._class_nodes.get(candidate_class_identity);
		if (candidate_class_node === undefined) {
			return false;
		}
		const options: CallableOwnershipMatchOptions = {
			class_interfaces: ownership_request.class_node.structure.interfaces,
			symbols: this._symbols,
			identities: this._identities,
			type_names_cache: this._type_names_cache,
			type_members_cache: this._type_members_cache,
			concrete_descendant_index: this._concrete_descendant_index,
			candidate_class_node,
			candidate_class_identity,
			request: ownership_request,
		};
		const ownership_match = new CallableOwnershipMatch(options);
		return ownership_match.match();
	}

	/** Responsibilities: _request graph initialization_. **/
	public constructor(class_nodes: CallableClassIndex, state: CallableOwnershipGraphState) {
		this._files_by_path = state.files_by_path;
		this._type_names_cache = state.type_names_cache;
		this._type_members_cache = state.type_members_cache;
		this._class_nodes = class_nodes;
		this._symbols = state.symbols;
		this._identities = state.identities;
		this._concrete_descendant_index = state.concrete_descendant_index;
	}

	/** Responsibilities: _callable ownership decision_. **/
	public match(request: CallableOwnershipRequest): boolean {
		const candidate_identities = this.candidate_class_identities(request);
		if (candidate_identities.length !== 1) {
			return false;
		}
		for (const candidate_identity of candidate_identities) {
			return this.match_candidate(request, candidate_identity);
		}
		return false;
	}
}
