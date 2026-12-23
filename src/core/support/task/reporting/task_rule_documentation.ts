import { RULE_DATA_BY_ID, RULE_DOCUMENT_PATHS_BY_ID } from "constants/constants";
import { PYTHON_LANGUAGE, TYPESCRIPT_CACHE_OWNER } from "src/constants";
import {
	PYTHON_RESTRICTIONS_DOCUMENT_NAME,
	RESTRICTIONS_SOURCE_DOCUMENT_NAME,
	TYPESCRIPT_RESTRICTIONS_DOCUMENT_NAME,
} from "src/core/support/task/constants";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskRuleDocumentationContract, TaskWorkspaceDocumentsContract } from "src/task_protocols";

/** Responsibilities: _rule document validation_, _rule document publication_. **/
export class TaskRuleDocumentation implements TaskRuleDocumentationContract {
	private readonly _documentation_root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _rule document name validation_. **/
	private validate_rule_names(documentation_directory: string, rule_ids: ReadonlySet<string>): void {
		const rule_id_list = [...rule_ids];
		const paths = rule_id_list.flatMap((rule_id) =>
			this.rule_documents(rule_id).map((path) => path.slice("docs/rules/".length)),
		);
		const expected_paths = new Set(paths);
		for (const path of this.documentation_entries(documentation_directory)) {
			if (!expected_paths.has(path)) {
				throw new Error(`Rule documentation path is unregistered or misplaced: ${path}`);
			}
		}
	}

	/** Responsibilities: _nested documentation paths_. **/
	private documentation_entries(documentation_directory: string, prefix = ""): string[] {
		return this._file_io.list_entries(documentation_directory).flatMap((entry) => {
			const nested_path = this._path_adapter.join(prefix, entry.name);
			if (entry.is_directory) {
				const nested_directory = this._path_adapter.join(documentation_directory, entry.name);
				return this.documentation_entries(nested_directory, nested_path);
			}
			return [nested_path];
		});
	}

	/** Responsibilities: _shared rule documentation fallback_. **/
	private source_document_path(rule_label: string, rule_id: string, language: string): string {
		let shared_path = "";
		for (const path of this.rule_documents(rule_id)) {
			if (language.length === 0 || path.includes(`/${language}/`)) {
				return this._path_adapter.join(this._documentation_root, path);
			}
			if (!path.includes(`/${TYPESCRIPT_CACHE_OWNER}/`) && !path.includes(`/${PYTHON_LANGUAGE}/`)) {
				shared_path = path;
			}
		}
		if (shared_path.length > 0) {
			return this._path_adapter.join(this._documentation_root, shared_path);
		}
		throw new Error(`Rule "${rule_label}" has no registered documentation path for ${language}.`);
	}

	/** Responsibilities: _agent language restriction documents_. **/
	private restriction_document_sources(): { source: string; name: string }[] {
		return [
			{
				source: this._path_adapter.join(
					this._documentation_root,
					"docs",
					"agent",
					TYPESCRIPT_CACHE_OWNER,
					RESTRICTIONS_SOURCE_DOCUMENT_NAME,
				),
				name: TYPESCRIPT_RESTRICTIONS_DOCUMENT_NAME,
			},
			{
				source: this._path_adapter.join(
					this._documentation_root,
					"docs",
					"agent",
					PYTHON_LANGUAGE,
					RESTRICTIONS_SOURCE_DOCUMENT_NAME,
				),
				name: PYTHON_RESTRICTIONS_DOCUMENT_NAME,
			},
		];
	}

	/** Responsibilities: _agent language restriction documents_. **/
	private copy_restriction_documents(staging_directory: string): void {
		const restrictions = this.restriction_document_sources();
		for (const restriction of restrictions) {
			const destination = this._file_io.file(this._path_adapter.join(staging_directory, restriction.name));
			this._file_io.file(restriction.source).copy_to(destination);
		}
	}

	/** Responsibilities: _rule document initialization_. **/
	public constructor(documentation_root: string, file_io: IOContract, path_adapter: NodePathAdapterProtocol) {
		this._documentation_root = documentation_root;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _rule documentation path index_. **/
	public rule_documents(rule_id: string): readonly string[] {
		const paths = RULE_DOCUMENT_PATHS_BY_ID.get(rule_id) ?? [];
		if (paths.length === 0) {
			throw new Error(`Rule "${rule_id}" is not registered for documentation.`);
		}
		return paths;
	}

	/** Responsibilities: _language-specific rule document path_. **/
	public source_path(rule_label: string): string {
		const suffix_start = rule_label.search(/\[(?:typescript|python)\]$/u);
		let rule_id = rule_label;
		let language = "";
		if (suffix_start >= 0) {
			rule_id = rule_label.slice(0, suffix_start);
			language = rule_label.slice(suffix_start + 1, -1);
		}
		return this.source_document_path(rule_label, rule_id, language);
	}

	/** Responsibilities: _rule document coverage_. **/
	public validate_rule_documents(): void {
		const documentation_directory = this._path_adapter.join(this._documentation_root, "docs", "rules");
		const rule_ids = new Set(RULE_DATA_BY_ID.keys());
		for (const rule_id of rule_ids) {
			for (const path of this.rule_documents(rule_id)) {
				const documentation_file = this._path_adapter.join(this._documentation_root, path);
				if (!this._file_io.path_is_file(documentation_file)) {
					throw new Error(`Rule "${rule_id}" is missing documentation: ${documentation_file}`);
				}
			}
		}
		this.validate_rule_names(documentation_directory, rule_ids);
	}

	/** Responsibilities: _rule document copying_. **/
	public copy_rule_documents(rule_ids: readonly string[], documents: TaskWorkspaceDocumentsContract): void {
		for (const rule_id of rule_ids) {
			const source = this.source_path(rule_id);
			const destination = documents.rule_document_path(rule_id);
			this._file_io.create_directory(this._path_adapter.dirname(destination));
			this._file_io.file(source).copy_to(this._file_io.file(destination));
		}
	}

	/** Responsibilities: _staged rule document copying_. **/
	public stage_rule_docs(
		rule_ids: readonly string[],
		staging_directory: string,
		documents: TaskWorkspaceDocumentsContract,
	): void {
		this._file_io.create_directory(staging_directory);
		for (const rule_label of rule_ids) {
			const source = this.source_path(rule_label);
			this._file_io
				.file(source)
				.copy_to(
					this._file_io.file(
						this._path_adapter.join(
							staging_directory,
							this._path_adapter.basename(documents.rule_document_path(rule_label)),
						),
					),
				);
		}
		if (rule_ids.length > 0) {
			this.copy_restriction_documents(staging_directory);
		}
	}
}
