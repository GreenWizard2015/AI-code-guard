import { dirname, join } from "node:path";
import type { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TaskRuleDocumentation } from "src/core/support/task/reporting/task_rule_documentation";
import { TaskBatchReplacement } from "src/core/support/task/reporting/workspace/reports/documents/task_batch_replacement";
import { TaskWorkspace } from "src/core/task_workspace";
import { ViolationValue } from "src/model/violation_value";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskBatchReplacementContract, TaskWorkspaceDocumentsContract } from "src/task_protocols";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

/** Responsibilities: _virtual issue-report state_, _source-backed violation creation_. **/
export class TaskIssueDocumentFixture {
	private readonly _root: string;
	private readonly _source_file: string;
	private readonly _source_available: boolean;
	public readonly _file_io: InMemoryFileIO;
	public readonly _documents: TaskWorkspaceDocumentsContract;
	public readonly _batch: TaskBatchReplacementContract;
	public readonly _path_adapter: NodePathAdapterProtocol;
	public readonly _violation: ViolationValue;

	/** Responsibilities: _issue-report fixture initialization_. **/
	public constructor(
		root: string,
		file_io: InMemoryFileIO,
		path_adapter: NodePathAdapterProtocol,
		crypto_adapter: NodeCryptoAdapter,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
		node_runtime_adapter: NodeRuntimeAdapterProtocol,
		source_file = "src/sample.ts",
		source_available = true,
	) {
		this._root = root;
		this._source_file = source_file;
		this._source_available = source_available;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		const workspace_root = join(root, ".ai-code-guard");
		this._documents = new TaskWorkspace(root, this._file_io, this._path_adapter);
		this._batch = new TaskBatchReplacement({
			documents: this._documents,
			workspace_root: workspace_root,
			rules_root: join(workspace_root, "rules"),
			file_io: this._file_io,
			path_adapter: this._path_adapter,
			crypto_adapter: crypto_adapter,
			unique_token_adapter,
			node_runtime_adapter,
		});
		this._violation = new ViolationValue({
			file: source_file,
			line: 1,
			message: "source cannot be parsed",
			hint: "fix the syntax",
			rule_id: "parse-error",
			scope_category: "file",
		});
	}

	/** Responsibilities: _fixture file seeding_. **/
	public prepare_files(): void {
		if (this._source_available) {
			this._file_io.seed_files(new Map([[join(this._root, this._source_file), "export const answer = 42;\n"]]));
		}
		const documentation = new TaskRuleDocumentation(this._root, this._file_io, this._path_adapter);
		const rule_document = documentation.source_path("parse-error[typescript]");
		this._file_io.create_directory(dirname(rule_document));
		this._file_io.file(rule_document).write_text("# Parse error\n");
		for (const [language, name] of [
			["typescript", "TypeScript"],
			["python", "Python"],
		] as const) {
			const restriction_document = join(this._root, "docs", "agent", language, "restrictions.md");
			this._file_io.create_directory(dirname(restriction_document));
			this._file_io.file(restriction_document).write_text(`# ${name} restrictions\n`);
		}
	}
}
