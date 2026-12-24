import type process_api from "node:process";
import type { ProcessLivenessContract } from "src/analysis_protocols";
import type { IOContract } from "src/io/protocols";
import type { TaskFileSelection } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	NodeCryptoAdapterProtocol,
	NodeRuntimeAdapterProtocol,
	NodeUniqueTokenAdapterProtocol,
} from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type {
	TaskBatchReplacementContract,
	TaskReportDocumentContract,
	TaskRuleDocumentationContract,
	TaskWorkspaceDocumentsContract,
} from "src/task_protocols";
import type { ReviewAgentSelection } from "src/task_review_types";
import type { QualityCheckRunOptions, TestRunnerRequest } from "test-runner/types";

export type TaskWorkspaceDocument = "report";
export type TaskSourceText = {
	available: boolean;
	lines: readonly string[];
};

export type TaskPublicationJournalState = {
	committed: boolean;
	rules_existed: boolean;
	existing_documents: readonly TaskWorkspaceDocument[];
	valid_rules_line: boolean;
	valid_documents: boolean;
};
export type TaskPublicationJournalDocumentState = {
	existing_documents: TaskWorkspaceDocument[];
	valid_documents: boolean;
};
export type TaskPublicationJournalPhase = { name: string; index: number };

/** Responsibilities: _publication rollback snapshot_. **/
export interface TaskBatchReplacementStateContract {
	transaction(): string;
	rules_existed(): boolean;
	existing_documents(): readonly TaskWorkspaceDocument[];
	recovery_documents(): ReadonlySet<TaskWorkspaceDocument>;
	rollback_failed(): boolean;
	restore(recovery: TaskPublicationRecoveryContract, lock: TaskPublicationLockContract): void;
	restore_failure(message: string, recovery: TaskPublicationRecoveryContract, lock: TaskPublicationLockContract): never;
}

/** Responsibilities: _publication owner_. **/
export interface TaskPublicationOwnerContract {
	abandoned_transaction(): string;
	owns_token(token: string): boolean;
	same_token(owner: TaskPublicationOwnerContract): boolean;
	valid(): boolean;
	live(): boolean;
}

/** Responsibilities: _publication journal_. **/
export interface TaskPublicationJournalContract {
	committed(): boolean;
	rules_to_restore(): boolean;
	valid(): boolean;
	prior_documents(): readonly TaskWorkspaceDocument[];
}

/** Responsibilities: _publication recovery_. **/
export interface TaskPublicationRecoveryContract {
	for_transaction(transaction: string): TaskPublicationRollbackContract;
	existing_documents(): ReadonlySet<TaskWorkspaceDocument>;
	recover_abandoned_transaction(owner: TaskPublicationOwnerContract): void;
}

/** Responsibilities: _transaction backup restoration_. **/
export interface TaskPublicationRollbackContract {
	restore(rules_existed: boolean, existing_documents: ReadonlySet<TaskWorkspaceDocument>): void;
}

/** Responsibilities: _publication lock_. **/
export interface TaskPublicationLockContract {
	acquire(): void;
	transaction(path: string): TaskPublicationTransactionContract;
	release(): void;
}

/** Responsibilities: _publication transaction operations_. **/
export interface TaskPublicationTransactionContract {
	begin(): void;
	write_journal(rules_existed: boolean, documents: ReadonlySet<TaskWorkspaceDocument>): void;
	commit(): void;
}

/** Responsibilities: _transaction path access_, _path ownership validation_. **/
export interface TaskPublicationTransactionPathContract {
	value(): string;
	validate(): void;
}

export type TaskPublicationTransactionOptions = {
	lock_path: string;
	owner_token: string;
	process_identity: string;
	path: TaskPublicationTransactionPathContract;
	file_io: IOContract;
};
export type TaskBatchReplacementOptions = {
	staged_rules: string;
	rule_ids: readonly string[];
	documents: ReadonlyMap<TaskWorkspaceDocument, string>;
};
export type TaskPublicationOwnerOptions = {
	pid: number;
	transaction: string;
	token: string;
	process_identity: string;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
};
export type TaskPublicationRecoveryClaimOptions = {
	lock_path: string;
	claim_path: string;
	owner_token: string;
	file_io: IOContract;
	process_liveness: ProcessLivenessContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
};
export type TaskPublicationLockOptions = {
	workspace_root: string;
	recovery: TaskPublicationRecoveryContract;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
};
export type TaskBatchReplacementDependencies = {
	documents: TaskWorkspaceDocumentsContract;
	workspace_root: string;
	rules_root: string;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
};
export type TaskIssueDocumentOptions = {
	root: string;
	documents: TaskWorkspaceDocumentsContract;
	batch: TaskBatchReplacementContract;
	documentation: TaskRuleDocumentationContract;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
};
export type TaskReportingReviewStateOptions = {
	root: string;
	reporting_root: string;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	runtime_adapter: NodeRuntimeAdapterProtocol;
};
export type TaskReviewOptions = {
	root: string;
	file_io: IOContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
};
export type StaleClaimOwnerSnapshot = {
	readonly owner_path: string;
	readonly exists: boolean;
	readonly text: string;
};

/** Responsibilities: _CLI project selection_. **/
export type CliProjectOptions = {
	ignored_directories: string[];
	entry_files: string[];
	root: string;
};

/** Responsibilities: _CLI review control_. **/
export type CliReviewOptions = {
	skip_review: boolean;
	force_review: boolean;
	review_agent: ReviewAgentSelection;
	review_stages: string[];
};

/** Responsibilities: _CLI lint task settings_. **/
export type CliTaskOptions = {
	batch_size: number;
	agent_mode: AgentPackageMode;
	cache_miss_usage: number;
};

/** Responsibilities: _CLI source filter diagnostics_. **/
export type CliSourceFilterOptions = {
	check_source_filters: boolean;
};

/** Responsibilities: _CLI option groups_. **/
export type CliOptions = {
	project: CliProjectOptions;
	review: CliReviewOptions;
	task: CliTaskOptions;
	source_filter: CliSourceFilterOptions;
};
/** Responsibilities: _CLI option validation_, _validation error reporting_. **/
export interface CliValidationContract {
	valid(): boolean;
	error_message(): string;
}
/** Responsibilities: _CLI option snapshot_, _validation contract_. **/
export interface CliOptionsParseResultContract extends CliValidationContract {
	options(): CliOptions;
}
/** Responsibilities: _CLI option failure_, _project exit status_. **/
export type ReviewStatus = {
	required: boolean;
	active: boolean;
	completed: boolean;
	failed: boolean;
};
export type LintTerminationKind = "normal" | "process-exit";
export type LintTermination = { readonly kind: LintTerminationKind; readonly code: number };
export type LintExitStatus = { lint_failed: boolean; review_failed: boolean; termination: LintTermination };
export type TestTargetLink = { readonly test_file: string; readonly production_files: readonly string[] };
/** Responsibilities: _package document input_, _snapshot identity_. **/
export type AgentPackageDocumentContext<TPackage> = {
	readonly agent_package: TPackage;
	readonly snapshot_id: string;
};
/** Responsibilities: _package detail input_. **/
export type AgentPackageDetailRequest<TPackage> = {
	readonly agent_package: TPackage;
};
/** Responsibilities: _package summary counts_. **/
export type AgentPackageSummaryCountsRequest = {
	readonly selected_count: number;
	readonly packaged_count: number;
	readonly excluded_count: number;
	readonly deferred_count: number;
	readonly suppressed_count: number;
	readonly unresolved_count: number;
};
/** Responsibilities: _agent package count_, _test target scope_. **/
export type AgentPackageMode = {
	readonly package_count: number;
	readonly test_target_links: readonly TestTargetLink[];
	readonly recommend_agents: boolean;
};

/** Responsibilities: _review files_, _clean report text_. **/
export type TaskReportingReviewPreparation = {
	readonly review_files: readonly string[];
	readonly clean_report: string;
};

/** Responsibilities: _task report options_. **/
export type TaskReportingOptions = {
	batch_size: number;
	skip_review: boolean;
};

/** Responsibilities: _agent package task report options_. **/
export type AgentPackageTaskReportingOptions = {
	batch_size: number;
	skip_review: boolean;
	agent_mode: AgentPackageMode;
};
/** Responsibilities: _agent package reporting input_. **/
export type AgentPackageReportingRequest = {
	violations: readonly ViolationContract[];
	options: AgentPackageTaskReportingOptions;
};
/** Responsibilities: _task batch output_, _publication documents_. **/
export type TaskReportingBatchContext = {
	selected_violations: readonly ViolationContract[];
	all_violations: readonly ViolationContract[];
	report_document: TaskReportDocumentContract;
	review_preparation: TaskReportingReviewPreparation;
	extra_output: string;
};
/** Responsibilities: _agent reporting input_, _review preparation_. **/
export type AgentPackageReportContext = {
	request: AgentPackageReportingRequest;
	review_preparation: TaskReportingReviewPreparation;
};
/** Responsibilities: _agent publication input_, _selected package findings_. **/
export type AgentPackagePublicationContext = {
	request: AgentPackageReportingRequest;
	selection: TaskFileSelection;
	review_preparation: TaskReportingReviewPreparation;
};
export type ReviewAgentRunOptions = {
	force_review: boolean;
	review_stages: readonly string[];
};

export type QualityCheckData = {
	label: string;
	command: string;
	args: readonly string[];
	environment: typeof process_api.env;
	supports_review_options: boolean;
	supports_review_agent: boolean;
};

/** Responsibilities: _quality check catalog access_. **/
export interface QualityCheckCatalogContract {
	all_checks(): QualityCheckData[];
}

/** Responsibilities: _quality check execution_. **/
export interface QualityCheckRunnerContract {
	run(options: QualityCheckRunOptions): number;
	run_test_request(request: TestRunnerRequest): number;
}

/** Responsibilities: _task reporting IO_, _rule-document source injection_. **/
export type TaskReportingDependencies = {
	file_io: IOContract;
	documentation: TaskRuleDocumentationContract;
	path_adapter: NodePathAdapterProtocol;
	crypto_adapter: NodeCryptoAdapterProtocol;
	unique_token_adapter: NodeUniqueTokenAdapterProtocol;
	node_runtime_adapter: NodeRuntimeAdapterProtocol;
	reporting_root: string;
};
