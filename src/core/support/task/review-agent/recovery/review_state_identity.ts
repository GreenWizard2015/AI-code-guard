import { IGNORED_DIRS } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { ReviewStateIdentityContract } from "src/core/support/task/review-agent/protocols";
import type { IOContract } from "src/io/protocols";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _review source fingerprinting_, _review state compatibility checks_. **/

export class ReviewStateIdentity implements ReviewStateIdentityContract {
	private readonly _ignored_directories: Set<string>;
	private readonly _root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _crypto_adapter: NodeCryptoAdapterProtocol;

	/** Responsibilities: _review source file discovery_. **/
	private source_files(directory: string): string[] {
		const files: string[] = [];
		for (const entry of this._file_io.list_entries(directory)) {
			if (entry.is_directory && this._ignored_directories.has(entry.name)) {
				continue;
			}
			const file = this._path_adapter.join(directory, entry.name);
			if (entry.is_directory) {
				files.push(...this.source_files(file));
				continue;
			}
			if (entry.is_file) {
				files.push(file);
			}
		}
		return files;
	}

	/** Responsibilities: _file identity framing_. **/
	private append_file_identity(parts: Uint8Array[], file: string): void {
		const buffer_adapter = new NodeRuntimeAdapter();
		const name = this._path_adapter.relative(this._root, file);
		const name_bytes = buffer_adapter.from(name, "utf8");
		const content = buffer_adapter.from(this._file_io.file(file).file_text(), "utf8");
		parts.push(
			buffer_adapter.from(`${name_bytes.byteLength}\0`, "utf8"),
			name_bytes,
			buffer_adapter.from(`${content.byteLength}\0`, "utf8"),
			content,
		);
	}

	/** Responsibilities: _review input identity_. **/
	public constructor(
		root: string,
		file_io: IOContract,
		path_adapter: NodePathAdapterProtocol,
		crypto_adapter: NodeCryptoAdapterProtocol,
	) {
		this._ignored_directories = IGNORED_DIRS;
		this._root = root;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
		this._crypto_adapter = crypto_adapter;
	}

	/** Responsibilities: _review input identity calculation_. **/
	public value(): string {
		const buffer_adapter = new NodeRuntimeAdapter();
		const files = this.source_files(this._root).sort();
		const parts: Uint8Array[] = [buffer_adapter.from(`${files.length}\0`, "utf8")];
		for (const file of files) {
			this.append_file_identity(parts, file);
		}
		return this._crypto_adapter.digest_bytes(parts);
	}

	/** Responsibilities: _review input identity matching_. **/
	public matches(expected: string): boolean {
		return this.value() === expected;
	}
}
