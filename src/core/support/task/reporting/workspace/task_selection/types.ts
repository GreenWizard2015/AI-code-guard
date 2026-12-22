import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { IOContract } from "src/io/protocols";
import type { TaskWorkspaceDocumentsContract } from "src/task_protocols";

export const PUBLICATION_JOURNAL_DESTINATION_FIELD = "destination";
export const PUBLICATION_JOURNAL_HAD_DESTINATION_FIELD = "had_destination";
export const PUBLICATION_JOURNAL_TASK_FILES_FIELD = "task_files";

/** Responsibilities: _journal descriptor validation inputs_. **/
export type PublicationJournalDescriptors = {
	readonly destination: PropertyDescriptor;
	readonly had_destination: PropertyDescriptor;
	readonly task_files: PropertyDescriptor;
};

/** Responsibilities: _publication journal decoding_. **/
export interface AgentTaskPackagePublicationJournalDecoderAdapterProtocol {
	decode(serialized: string): AgentTaskPackagePublicationJournal;
}

export type AgentTaskPackagePublicationJournal = {
	readonly destination: string;
	readonly had_destination: boolean;
	readonly task_files: AgentTaskPackageTaskFiles;
};

export type AgentTaskPackageTaskFiles = ReadonlyMap<string, string>;

export type AgentTaskPackageTaskFile = {
	readonly name: string;
	readonly text: string;
};

/** Responsibilities: _agent finding rows context_. **/
export type AgentTaskPackageFindingRowsContext = {
	readonly root: string;
	readonly documents: TaskWorkspaceDocumentsContract;
	readonly file_io: IOContract;
	readonly boundary_failures: SystemFailureClassificationContract;
	readonly path_adapter: NodePathAdapterProtocol;
};

export type AgentTaskPackageRecoveryRequest = {
	readonly transaction_path: string;
	readonly journal: AgentTaskPackagePublicationJournal;
};

export type AgentTaskPackageJournalRecoveryRequest = {
	readonly transaction_path: string;
	readonly journal_path: string;
};
