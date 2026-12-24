import { AI_CODE_GUARD_DIRECTORY } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { AgentTaskPackageMarkdown } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_markdown";
import { AgentTaskPackagePublicationJournalDecoderAdapter } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication_journal_decoder_adapter";
import { AgentTaskPackagePublicationRecovery } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication_recovery";
import { AgentTaskPackagePublicationTransaction } from "src/core/support/task/reporting/workspace/task_selection/agent_task_package_publication_transaction";
import { AgentPackageAssignmentStore } from "src/core/support/task/reporting/workspace/task_selection/assignment/ownership/agent_package_assignment_store";
import {
	AGENT_PACKAGE_TASKS_DIRECTORY_NAME,
	AGENT_TASK_PACKAGE_TRANSACTION_PREFIX,
} from "src/core/support/task/reporting/workspace/task_selection/constants";
import { AgentPackagePlanIntegrity } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_plan_integrity";
import { AgentPackagePlanner } from "src/core/support/task/reporting/workspace/task_selection/planning/agent_package_planner";
import type { IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type {
	AgentPackageAssignmentStoreContract,
	AgentPackagePlan,
	AgentPackagePublicationData,
	AgentPackagePublicationRequest,
	AgentTaskPackageMarkdownContract,
	AgentTaskPackagePublicationContract,
} from "src/task_selection_types";
import type { TestTargetLink } from "src/task_types";

/** Responsibilities: _package planning_, _atomic publication_. **/
export class AgentTaskPackagePublication implements AgentTaskPackagePublicationContract {
	private readonly _root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _markdown: AgentTaskPackageMarkdownContract;
	private readonly _assignment_store: AgentPackageAssignmentStoreContract;

	/** Responsibilities: _package plan validation_. **/
	private validated_plan(
		selected_findings: readonly ViolationContract[],
		test_target_links: readonly TestTargetLink[],
		package_count: number,
		batch_size: number,
	): AgentPackagePlan {
		const previous_assignments = this._assignment_store.previous_assignments();
		const planner = new AgentPackagePlanner(this._root, this._path_adapter, previous_assignments);
		const plan = planner.plan(selected_findings, test_target_links, package_count, batch_size);
		const validator = new AgentPackagePlanIntegrity(this._root, this._path_adapter);
		validator.validate(plan, selected_findings);
		return plan;
	}

	/** Responsibilities: _publication recovery setup_. **/
	private recover_publication(workspace: string, destination: string): void {
		this._file_io.create_directory(workspace);
		const journal_decoder = new AgentTaskPackagePublicationJournalDecoderAdapter(new NodeRuntimeAdapter());
		const recovery = new AgentTaskPackagePublicationRecovery(
			this._file_io,
			this._path_adapter,
			destination,
			journal_decoder,
		);
		recovery.recover(workspace);
	}

	/** Responsibilities: _publication task data_. **/
	private publication_data(
		plan: AgentPackagePlan,
		request: AgentPackagePublicationRequest,
	): AgentPackagePublicationData {
		return {
			plan,
			snapshot_id: this._markdown.snapshot_id(request.snapshot_findings),
			request,
		};
	}

	/** Responsibilities: _transaction file publication_. **/
	private publish_transaction(transaction: string, data: AgentPackagePublicationData): void {
		const publication = new AgentTaskPackagePublicationTransaction(
			this._file_io,
			this._path_adapter,
			this._markdown,
			transaction,
			data,
		);
		publication.publish();
	}

	/** Responsibilities: _staged transaction creation_. **/
	private publish_plan(data: AgentPackagePublicationData): void {
		const workspace = this._path_adapter.join(this._root, AI_CODE_GUARD_DIRECTORY);
		const destination = this._path_adapter.join(workspace, AGENT_PACKAGE_TASKS_DIRECTORY_NAME);
		this.recover_publication(workspace, destination);
		const transaction = this._file_io.temporary_directory(workspace, AGENT_TASK_PACKAGE_TRANSACTION_PREFIX);
		this.publish_transaction(transaction, data);
	}

	/** Responsibilities: _publication setup_. **/
	public constructor(
		root: string,
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		crypto_adapter: NodeCryptoAdapterProtocol,
	) {
		this._root = root;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._markdown = new AgentTaskPackageMarkdown(root, file_io, crypto_adapter, path_adapter);
		this._assignment_store = new AgentPackageAssignmentStore(root, file_io, path_adapter);
	}

	/** Responsibilities: _package publication_. **/
	public publish(request: AgentPackagePublicationRequest): AgentPackagePlan {
		const plan = this.validated_plan(
			request.selected_findings,
			request.test_target_links,
			request.package_count,
			request.batch_size,
		);
		const data = this.publication_data(plan, request);
		this.publish_plan(data);
		return plan;
	}
}
