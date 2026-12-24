import { join } from "node:path";
import { RULE_DATA_BY_ID } from "constants/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { TaskReporting } from "src/core/support/task/reporting/workspace/reports/documents/task_reporting";
import type { IOContract } from "src/io/protocols";
import { ViolationValue } from "src/model/violation_value";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { TaskPublicationFaultIO } from "tests/bridge/ts/core/support/task-publication-fault-io";
import type { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import type { TaskReportingMemoryWorkspace } from "tests/bridge/ts/core/support/task-reporting-memory-workspace";

/** Responsibilities: _publication recovery workspaces_, _transaction fault setup_. **/
export class TaskPublicationRecoveryTestFixtures {
	private readonly _files: Map<string, string>;
	private readonly _fixture_factory: TaskReportingMemoryFixture;

	/** Responsibilities: _publication fixture setup_. **/
	public constructor(fixture_factory: TaskReportingMemoryFixture) {
		this._files = new Map([
			["a.ts", "const first = 1;\n"],
			["b.ts", "const first = 1;\n"],
		]);
		this._fixture_factory = fixture_factory;
	}

	/** Responsibilities: _task reporting workspace creation_. **/
	public create_reporting_fixture(): TaskReportingMemoryWorkspace {
		return this._fixture_factory.create(this._files);
	}

	/** Responsibilities: _directory failure fixture creation_. **/
	public create_temporary_directory_failure_fixture(): {
		workspace: TaskReportingMemoryWorkspace<IOContract>;
		lock_path: string;
		options: { readonly batch_size: 10; readonly skip_review: false };
	} {
		const file_io = new TaskPublicationFaultIO(new InMemoryFileIO());
		const workspace = this._fixture_factory.create_with_file_io_factory(this._files, (root, files) => {
			const absolute_files = new Map<string, string>();
			for (const [path, content] of files) {
				absolute_files.set(join(root, path), content);
			}
			file_io.seed_files(absolute_files);
			return file_io;
		});
		file_io.fail_next_transaction_allocation();
		const options = { batch_size: 10, skip_review: false } as const;
		return {
			workspace,
			lock_path: join(workspace._root, ".ai-code-guard", ".task-publication-lock"),
			options,
		};
	}

	/** Responsibilities: _publication violation construction_. **/
	public violation(file: string, line: number, rule_id: string): ViolationValue {
		const rule_data = RULE_DATA_BY_ID.get(rule_id);
		if (rule_data === undefined) {
			throw new Error(`Unknown fixture rule "${rule_id}".`);
		}
		return new ViolationValue({
			file,
			line,
			message: `${rule_id} message`,
			hint: `${rule_id} hint`,
			rule_id,
			scope_category: rule_data.scope_category,
		});
	}

	/** Responsibilities: _malformed journal recovery_. **/
	public malformed_journal_fixture(): TaskReportingMemoryWorkspace {
		const fixture = this.create_reporting_fixture();
		const { _root, _file_io: io } = fixture;
		const crypto_adapter = new NodeCryptoAdapter();
		const task_reporting = new TaskReporting(_root, {
			file_io: io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const options = { batch_size: 10, skip_review: false } as const;
		task_reporting.format([this.violation("a.ts", 1, "parse-error")], options);
		const workspace = join(_root, ".ai-code-guard");
		const transaction = io.temporary_directory(_root, ".ai-code-guard-task-");
		io.file(join(transaction, "journal")).write_text("malformed\nunknown-document");
		const lock = join(workspace, ".task-publication-lock");
		io.create_directory(lock);
		io.file(join(lock, "owner")).write_text(`999999999\n${transaction}\n`);
		return fixture;
	}

	/** Responsibilities: _outside transaction recovery_. **/
	public outside_transaction_fixture(): TaskReportingMemoryWorkspace {
		const fixture = this.create_reporting_fixture();
		const { _root, _file_io: io } = fixture;
		const crypto_adapter = new NodeCryptoAdapter();
		const task_reporting = new TaskReporting(_root, {
			file_io: io,
			documentation: fixture._documentation,
			path_adapter: fixture._path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
			reporting_root: fixture._reporting_root,
			node_runtime_adapter: new NodeRuntimeAdapter(),
		});
		const options = { batch_size: 10, skip_review: false } as const;
		task_reporting.format([this.violation("a.ts", 1, "parse-error")], options);
		const workspace = join(_root, ".ai-code-guard");
		const transaction = join(_root, "outside-transaction");
		io.create_directory(transaction);
		io.file(join(transaction, "journal")).write_text("prepared\n0");
		const lock = join(workspace, ".task-publication-lock");
		io.create_directory(lock);
		io.file(join(lock, "owner")).write_text(`999999999\n${transaction}\nold-token\n`);
		return fixture;
	}

	/** Responsibilities: _abandoned publication staging_. **/
	public stage_abandoned_publication(
		file_io: IOContract,
		root: string,
		workspace: string,
	): { transaction: string; lock: string } {
		const transaction = file_io.temporary_directory(root, ".ai-code-guard-task-");
		file_io.move_path(join(workspace, "rules"), join(transaction, "rules"));
		file_io.create_directory(join(workspace, "rules"));
		file_io.file(join(workspace, "rules", "partial.md")).write_text("partial\n");
		file_io.move_path(join(workspace, "report.md"), join(transaction, "report.md"));
		file_io.file(join(transaction, "journal")).write_text("1\nreport");
		const lock = join(workspace, ".task-publication-lock");
		file_io.create_directory(lock);
		file_io.file(join(lock, "owner")).write_text(`999999999\n${transaction}\n`);
		return { transaction, lock };
	}

	/** Responsibilities: _abandoned transaction lock creation_. **/
	public create_abandoned_lock(fixture: TaskReportingMemoryWorkspace, transaction: string): string {
		const lock = join(fixture._root, ".ai-code-guard", ".task-publication-lock");
		fixture._file_io.create_directory(lock);
		fixture._file_io.file(join(lock, "owner")).write_text(`999999999\n${transaction}\nold-token\n`);
		return lock;
	}

	/** Responsibilities: _sibling transaction recovery_. **/
	public sibling_transaction_fixture(): TaskReportingMemoryWorkspace {
		const fixture = this.create_reporting_fixture();
		const transaction = join(fixture._root, ".ai-code-guard-task-container", "unrelated");
		fixture._file_io.create_directory(transaction);
		fixture._file_io.file(join(transaction, "journal")).write_text("committed\n0\nreport");
		this.create_abandoned_lock(fixture, transaction);
		return fixture;
	}

	/** Responsibilities: _symlink transaction recovery_. **/
	public symlink_transaction_fixture(): TaskReportingMemoryWorkspace {
		const fixture = this.create_reporting_fixture();
		const outside = join(fixture._root, "unrelated-transaction");
		const transaction_link = join(fixture._root, ".ai-code-guard-task-link");
		fixture._file_io.create_directory(outside);
		fixture._file_io.file(join(outside, "journal")).write_text("committed\n0\nreport");
		fixture._file_io.create_symbolic_link(transaction_link, outside);
		this.create_abandoned_lock(fixture, transaction_link);
		return fixture;
	}
}
