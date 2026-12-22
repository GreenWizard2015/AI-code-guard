import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TaskViolationPathContract } from "src/reporting_protocols";

/** Responsibilities: _task report path identity_, _directory ancestry_. **/
export class TaskViolationPath implements TaskViolationPathContract {
	private readonly _absolute_path: string;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _task report path normalization_. **/
	public constructor(root: string, file: string, path_adapter: NodePathAdapterProtocol) {
		this._path_adapter = path_adapter;
		this._absolute_path = path_adapter.resolve(root, file);
	}

	/** Responsibilities: _same-file path comparison_. **/
	public same_file_as(candidate: TaskViolationPathContract): boolean {
		return candidate.matches_absolute_path(this._absolute_path);
	}

	/** Responsibilities: _strict directory descendant classification_. **/
	public descendant_of(directory: TaskViolationPathContract): boolean {
		return directory.contains_descendant_path(this._absolute_path);
	}

	/** Responsibilities: _absolute path identity comparison_. **/
	public matches_absolute_path(candidate: string): boolean {
		return this._absolute_path === candidate;
	}

	/** Responsibilities: _strict descendant path comparison_. **/
	public contains_descendant_path(candidate: string): boolean {
		const path_from_directory = this._path_adapter.relative(this._absolute_path, candidate);
		if (path_from_directory.length === 0 || path_from_directory === "." || path_from_directory === "..") {
			return false;
		}
		if (path_from_directory.startsWith("../") || path_from_directory.startsWith("..\\")) {
			return false;
		}
		return !this._path_adapter.absolute(path_from_directory);
	}
}
