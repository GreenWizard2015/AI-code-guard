import {
	AGENT_PACKAGE_TASKS_DIRECTORY_NAME,
	AGENT_TASK_PACKAGE_BACKUP_DIRECTORY_NAME,
	AGENT_TASK_PACKAGE_JOURNAL_FILE_NAME,
	AGENT_TASK_PACKAGE_OUTPUT_CHANGED_MESSAGE,
	AGENT_TASK_PACKAGE_TRANSACTION_PREFIX,
} from "src/core/support/task/reporting/workspace/task_selection/constants";
import { TASK_PUBLICATION_JOURNAL_COMMITTED } from "src/core/support/task/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { FileEntry, IOContract } from "src/io/protocols";
import type {
	AgentTaskPackagePublicationJournalDecoderAdapterProtocol,
	AgentTaskPackageJournalRecoveryRequest,
	AgentTaskPackagePublicationJournal,
	AgentTaskPackageRecoveryRequest,
	AgentTaskPackageTaskFile,
} from "src/core/support/task/reporting/workspace/task_selection/types";

/** Responsibilities: _journal validation_, _transaction recovery_. **/
export class AgentTaskPackagePublicationRecovery {
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _destination: string;
	private readonly _journal_decoder: AgentTaskPackagePublicationJournalDecoderAdapterProtocol;

	/** Responsibilities: _publication output directory validation_. **/
	private validate_output_directory(): void {
		const directory = this._file_io.file(this._destination);
		const is_symbolic_link = directory.symbolic_link();
		if (is_symbolic_link) {
			throw new Error(`Package output changed after interrupted publication: ${this._destination}`);
		}
		const is_directory = this._file_io.path_is_directory(this._destination);
		if (!is_directory) {
			throw new Error(`Package output changed after interrupted publication: ${this._destination}`);
		}
	}

	/** Responsibilities: _published output names_. **/
	private output_names_match(entries: readonly FileEntry[], expected_names: readonly string[]): boolean {
		const actual_names = entries.map((entry) => entry.name).sort();
		const names_count_mismatch = actual_names.length !== expected_names.length;
		if (names_count_mismatch) {
			return false;
		}
		return actual_names.every((name, index) => name === expected_names[index]);
	}

	/** Responsibilities: _task file content validation_. **/
	private validate_file_contents(
		entries: readonly FileEntry[],
		expected_texts: readonly AgentTaskPackageTaskFile[],
	): void {
		for (const expected_file of expected_texts) {
			const entry = entries.find((candidate) => candidate.name === expected_file.name);
			if (entry === undefined || entry.is_file !== true) {
				throw new Error(`${AGENT_TASK_PACKAGE_OUTPUT_CHANGED_MESSAGE} ${this._destination}`);
			}
			const file_path = this._path_adapter.join(this._destination, expected_file.name);
			const file_text = this._file_io.file(file_path).file_text();
			if (file_text !== expected_file.text) {
				throw new Error(`${AGENT_TASK_PACKAGE_OUTPUT_CHANGED_MESSAGE} ${this._destination}`);
			}
		}
	}

	/** Responsibilities: _publication journal parsing_. **/
	private publication_journal(journal_path: string): AgentTaskPackagePublicationJournal {
		try {
			const serialized_journal = this._file_io.file(journal_path).file_text();
			return this._journal_decoder.decode(serialized_journal);
		} catch (error) {
			throw new Error(`Package publication journal is damaged at ${journal_path}: ${String(error)}`);
		}
	}

	/** Responsibilities: _transaction journal validation_. **/
	private validated_transaction_journal(journal_path: string): AgentTaskPackagePublicationJournal {
		if (this._file_io.file(journal_path).symbolic_link()) {
			throw new Error(`Package publication journal is a symbolic link: ${journal_path}`);
		}
		const journal = this.publication_journal(journal_path);
		if (this._path_adapter.resolve(journal.destination) !== this._destination) {
			throw new Error(`Package publication journal has unsafe paths: ${journal_path}`);
		}
		return journal;
	}

	/** Responsibilities: _uncommitted transaction restoration_. **/
	private restore_uncommitted_transaction(request: AgentTaskPackageRecoveryRequest): void {
		const committed_path = this._path_adapter.join(
			request.transaction_path,
			TASK_PUBLICATION_JOURNAL_COMMITTED,
		);
		const committed = this._file_io.file(committed_path).path_exists();
		if (!committed) {
			this.restore_publication(request);
		}
	}

	/** Responsibilities: _publication restoration_. **/
	private restore_publication(request: AgentTaskPackageRecoveryRequest): void {
		const task_backup = this._path_adapter.join(
			request.transaction_path,
			AGENT_TASK_PACKAGE_BACKUP_DIRECTORY_NAME,
			AGENT_PACKAGE_TASKS_DIRECTORY_NAME,
		);
		if (this._file_io.file(task_backup).path_exists()) {
			this.validate_task_files(request.journal);
			this._file_io.remove_path(this._destination);
			this._file_io.move_path(task_backup, this._destination);
			return;
		}
		if (!request.journal.had_destination) {
			this.validate_task_files(request.journal);
			this._file_io.remove_path(this._destination);
		}
	}

	/** Responsibilities: _journaled transaction recovery_. **/
	private recover_journaled_transaction(request: AgentTaskPackageJournalRecoveryRequest): void {
		const journal = this.validated_transaction_journal(request.journal_path);
		this.restore_uncommitted_transaction({ transaction_path: request.transaction_path, journal });
		this._file_io.remove_path(request.transaction_path);
	}

	/** Responsibilities: _single transaction recovery_. **/
	private recover_transaction(transaction: string): void {
		const journal_path = this._path_adapter.join(transaction, AGENT_TASK_PACKAGE_JOURNAL_FILE_NAME);
		if (!this._file_io.file(journal_path).path_exists()) {
			this._file_io.remove_path(transaction);
			return;
		}
		this.recover_journaled_transaction({ transaction_path: transaction, journal_path });
	}

	/** Responsibilities: _existing task file checks_. **/
	private existing_task_files(journal: AgentTaskPackagePublicationJournal): void {
		this.validate_output_directory();
		const entries = this._file_io.list_entries(this._destination);
		const task_file_entries = [...journal.task_files];
		const expected_texts = task_file_entries.map(([name, text]) => ({ name, text }));
		const expected_names = expected_texts.map((file) => file.name);
		expected_names.sort((left, right) => left.localeCompare(right));
		if (!this.output_names_match(entries, expected_names)) {
			throw new Error(`${AGENT_TASK_PACKAGE_OUTPUT_CHANGED_MESSAGE} ${this._destination}`);
		}
		this.validate_file_contents(entries, expected_texts);
	}

	/** Responsibilities: _recovery initialization_. **/
	public constructor(
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		destination: string,
		journal_decoder: AgentTaskPackagePublicationJournalDecoderAdapterProtocol,
	) {
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._destination = destination;
		this._journal_decoder = journal_decoder;
	}

	/** Responsibilities: _published task file validation_. **/
	public validate_task_files(journal: AgentTaskPackagePublicationJournal): void {
		const directory = this._file_io.file(this._destination);
		if (!directory.path_exists()) {
			return;
		}
		this.existing_task_files(journal);
	}

	/** Responsibilities: _abandoned publication cleanup_. **/
	public recover(workspace: string): void {
		for (const entry of this._file_io.list_entries(workspace)) {
			if (!entry.name.startsWith(AGENT_TASK_PACKAGE_TRANSACTION_PREFIX) || !entry.is_directory) {
				continue;
			}
			const transaction = this._path_adapter.join(workspace, entry.name);
			if (this._file_io.file(transaction).symbolic_link()) {
				throw new Error(`Package publication transaction is a symbolic link: ${transaction}`);
			}
			this.recover_transaction(transaction);
		}
	}
}
