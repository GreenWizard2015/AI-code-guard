import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { NodePlatformRuntimeAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _Node operating system paths_, _file URL conversion_. **/
export class NodePlatformAdapter implements NodePlatformRuntimeAdapterProtocol {
	private readonly _home_directory: string;
	private readonly _temporary_directory_root: string;

	/** Responsibilities: _file URL validation_. **/
	private valid_file_url(url: string): boolean {
		if (!URL.canParse(url)) {
			return false;
		}
		const parsed_url = new URL(url);
		return parsed_url.protocol === "file:";
	}

	/** Responsibilities: _platform environment snapshot_. **/
	public constructor() {
		this._home_directory = homedir();
		this._temporary_directory_root = tmpdir();
	}

	/** Responsibilities: _user home directory lookup_. **/
	public home_directory(): string {
		return this._home_directory;
	}

	/** Responsibilities: _Git configuration directory_. **/
	public git_config_directory(): string {
		return join(this._home_directory, ".config", "git");
	}

	/** Responsibilities: _Git configuration file_. **/
	public git_config_file(file_name: string): string {
		return join(this.git_config_directory(), file_name);
	}

	/** Responsibilities: _temporary directory root lookup_. **/
	public temporary_directory_root(): string {
		return this._temporary_directory_root;
	}

	/** Responsibilities: _file path conversion_. **/
	public resolve_file_path(module_url: string, relative_path: string): string {
		const resolved_url = new URL(relative_path, module_url);
		const serialized_url = resolved_url.href;
		return this.file_path(serialized_url);
	}

	/** Responsibilities: _file path conversion_. **/
	public file_path(url: string): string {
		if (!this.valid_file_url(url)) {
			throw new TypeError("Expected a file URL.");
		}
		return fileURLToPath(url);
	}

	/** Responsibilities: _file URL creation_. **/
	public file_url(path: string): string {
		return pathToFileURL(path).href;
	}
}
