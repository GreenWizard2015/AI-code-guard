import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _placement analysis input contract_. **/
export type PlacementAnalysisOptions = {
	readonly root: string;
	readonly files: ReadonlySet<string>;
	readonly target: string;
	readonly importers: string[];
	readonly directory_source_counts: ReadonlyMap<string, number>;
	readonly path_adapter: NodePathAdapterProtocol;
};
