import type { SystemFailureClassificationContract } from "src/analysis_protocols";
import type { IOContract } from "src/io/protocols";
import type { TaskWorkspaceDocumentsContract } from "src/task_protocols";

/** Responsibilities: _agent finding rows context_. **/
export type AgentTaskPackageFindingRowsContext = {
	readonly root: string;
	readonly documents: TaskWorkspaceDocumentsContract;
	readonly file_io: IOContract;
	readonly boundary_failures: SystemFailureClassificationContract;
};
