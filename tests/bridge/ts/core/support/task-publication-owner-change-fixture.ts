import { join, resolve } from "node:path";
import type { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import type { TaskReportingMemoryWorkspace } from "tests/bridge/ts/core/support/task-reporting-memory-workspace";
import type { RecoveryOwnerChangeIO } from "tests/core/support/task/reporting/workspace/recovery_owner_change_io";

/** Responsibilities: _publication owner change_, _fixture lifecycle_. **/
export class TaskPublicationOwnerChangeFixture {
	private readonly _file_io: RecoveryOwnerChangeIO;
	private readonly _fixture_factory: TaskReportingMemoryFixture;
	private _workspace = "";
	private _lock = "";
	private _transaction = "";
	private _replacement_documents: Map<string, string>;

	/** Responsibilities: _owner change source seeding_. **/
	private seed_files(root: string, files: ReadonlyMap<string, string>): RecoveryOwnerChangeIO {
		const absolute_files = new Map<string, string>();
		for (const [file, text] of files) {
			absolute_files.set(resolve(root, file), text);
		}
		this._file_io.seed_files(absolute_files);
		return this._file_io;
	}

	/** Responsibilities: _prior publication state_. **/
	private prepare_documents(fixture: TaskReportingMemoryWorkspace<RecoveryOwnerChangeIO>): void {
		const { _root, _documents, _file_io: io } = fixture;
		this._workspace = join(_root, ".ai-code-guard");
		const rules_root = join(this._workspace, "rules");
		_documents.write_document("report", "prior report\n");
		io.create_directory(rules_root);
		io.file(join(rules_root, "prior-rule.md")).write_text("prior rule\n");
	}

	/** Responsibilities: _abandoned publication state_. **/
	private prepare_transaction(fixture: TaskReportingMemoryWorkspace<RecoveryOwnerChangeIO>): void {
		const { _root, _documents, _file_io: io } = fixture;
		const rules_root = join(this._workspace, "rules");
		this._transaction = io.temporary_directory(_root, ".ai-code-guard-task-");
		io.move_path(rules_root, join(this._transaction, "rules"));
		io.create_directory(rules_root);
		io.file(join(rules_root, "partial.md")).write_text("partial\n");
		io.move_path(_documents.path_for_document("report"), join(this._transaction, "report.md"));
		io.file(join(this._transaction, "journal")).write_text("1\nreport");
		this._lock = join(this._workspace, ".task-publication-lock");
		io.create_directory(this._lock);
		io.file(join(this._lock, "owner")).write_text(`999999999\n${this._transaction}\nold-token\n`);
		this._replacement_documents = new Map([[_documents.path_for_document("report"), "replacement report\n"]]);
		io.change_owner_on_journal_read(
			join(this._transaction, "journal"),
			join(this._lock, "owner"),
			this._replacement_documents,
		);
	}

	/** Responsibilities: _owner change fixture initialization_. **/
	public constructor(file_io: RecoveryOwnerChangeIO, fixture_factory: TaskReportingMemoryFixture) {
		this._file_io = file_io;
		this._fixture_factory = fixture_factory;
		this._replacement_documents = new Map<string, string>();
	}

	/** Responsibilities: _owner change fixture creation_. **/
	public create(): TaskReportingMemoryWorkspace<RecoveryOwnerChangeIO> {
		const fixture = this._fixture_factory.create_with_file_io_factory(
			new Map([
				["a.ts", "const first = 1;\n"],
				["b.ts", "const first = 1;\n"],
			]),
			(root, files) => this.seed_files(root, files),
		);
		this.prepare_documents(fixture);
		this.prepare_transaction(fixture);
		return fixture;
	}

	/** Responsibilities: _owner change workspace path_. **/
	public workspace(): string {
		return this._workspace;
	}

	/** Responsibilities: _owner change lock path_. **/
	public lock(): string {
		return this._lock;
	}

	/** Responsibilities: _owner change transaction path_. **/
	public transaction(): string {
		return this._transaction;
	}

	/** Responsibilities: _replacement publication documents_. **/
	public replacement_documents(): ReadonlyMap<string, string> {
		return this._replacement_documents;
	}
}
