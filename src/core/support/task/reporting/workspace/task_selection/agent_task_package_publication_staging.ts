import { AGENT_TASK_PACKAGE_SUMMARY_FILE_NAME } from "src/core/support/task/reporting/workspace/task_selection/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	AgentPackagePublicationData,
	AgentTaskPackageMarkdownContract,
	AgentWorkPackage,
} from "src/task_selection_types";

/** Responsibilities: _package document staging_, _summary artifact staging_. **/
export class AgentTaskPackagePublicationStaging {
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _markdown: AgentTaskPackageMarkdownContract;
	private readonly _staging_directory: string;
	private readonly _data: AgentPackagePublicationData;
	private readonly _selected_finding_count: number;

	/** Responsibilities: _package Markdown staging_. **/
	private package_markdown_file(agent_package: AgentWorkPackage): void {
		const package_number = String(agent_package.number).padStart(2, "0");
		const package_name = `agent-${package_number}.md`;
		const package_path = this._path_adapter.join(this._staging_directory, package_name);
		const package_text = this._markdown.package_markdown(agent_package, this._data.snapshot_id);
		this._file_io.file(package_path).write_text(package_text);
	}

	/** Responsibilities: _package artifact writing_. **/
	private package_files(): void {
		for (const agent_package of this._data.plan.packages) {
			this.package_markdown_file(agent_package);
		}
	}

	/** Responsibilities: _staging initialization_. **/
	public constructor(
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		markdown: AgentTaskPackageMarkdownContract,
		staging_directory: string,
		data: AgentPackagePublicationData,
	) {
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._markdown = markdown;
		this._staging_directory = staging_directory;
		this._data = data;
		this._selected_finding_count = data.request.selected_findings.length;
	}

	/** Responsibilities: _publication summary staging_. **/
	public write_summary_file(): void {
		const summary = this._markdown.summary_markdown({
			plan: this._data.plan,
			snapshot_id: this._data.snapshot_id,
			selected_findings: this._selected_finding_count,
			deferred_findings: this._data.request.deferred_findings,
			suppressed_findings: this._data.request.suppressed_findings,
		});
		const summary_path = this._path_adapter.join(this._staging_directory, AGENT_TASK_PACKAGE_SUMMARY_FILE_NAME);
		this._file_io.file(summary_path).write_text(summary);
	}

	/** Responsibilities: _package files writing_. **/
	public write_package_files(): void {
		this._file_io.create_directory(this._staging_directory);
		this.package_files();
	}
}
