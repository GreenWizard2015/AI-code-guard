import type {
	CallableConcreteDescendantIndexContract,
	CallableSourceIdentityGraphContract,
	CallableSymbolIndexContract,
} from "src/analysis_protocols";
import type { ParsedFile } from "src/analysis/metrics/types";
import type { StringReadonlySetMap, StringSetMap } from "src/analysis_types";
import type { AstClassNode } from "src/types";
import type { CallableOwnershipRequest } from "src/types";

export type CallableOwnershipMatchOptions = {
	readonly class_interfaces: readonly string[];
	readonly symbols: CallableSymbolIndexContract;
	readonly identities: CallableSourceIdentityGraphContract;
	readonly type_names_cache: StringSetMap;
	readonly type_members_cache: StringReadonlySetMap;
	readonly concrete_descendant_index: CallableConcreteDescendantIndexContract;
	readonly candidate_class_node: AstClassNode;
	readonly candidate_class_identity: string;
	readonly request: CallableOwnershipRequest;
};

export type CallableOwnershipGraphState = {
	readonly files_by_path: Map<string, ParsedFile>;
	readonly type_names_cache: StringSetMap;
	readonly type_members_cache: StringReadonlySetMap;
	readonly symbols: CallableSymbolIndexContract;
	readonly identities: CallableSourceIdentityGraphContract;
	readonly concrete_descendant_index: CallableConcreteDescendantIndexContract;
};
