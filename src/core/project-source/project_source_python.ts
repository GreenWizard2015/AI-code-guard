import { PythonProjectImportSession } from "src/core/project-source/python-imports/python_project_import_session";
import type { PythonImportSessionCache } from "src/python_types";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { ProjectSourcePythonContract, PythonImportSessionContract } from "src/source_protocols";

/** Responsibilities: _Python import snapshot ownership_, _Python import index reuse_. **/
export class ProjectSourcePython implements ProjectSourcePythonContract {
	private readonly _root: string;
	private readonly _file_index: PythonImportFileIndexContract;
	private readonly _sessions: PythonImportSessionCache;

	/** Responsibilities: _Python import resolver initialization_. **/
	public constructor(root: string, file_index: PythonImportFileIndexContract) {
		this._root = root;
		this._file_index = file_index;
		this._sessions = new WeakMap<ReadonlySet<string>, PythonImportSessionContract>();
	}

	/** Responsibilities: _Python import snapshot access_. **/
	public for_files(files: ReadonlySet<string>): PythonImportSessionContract {
		let session = this._sessions.get(files);
		if (session === undefined) {
			session = new PythonProjectImportSession(this._root, files, this._file_index);
			this._sessions.set(files, session);
		}
		return session;
	}
}
