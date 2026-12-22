import { basename, delimiter, dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from "node:path";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _Node path adaptation_, _path operation compatibility_. **/
export class NodePathAdapter implements NodePathAdapterProtocol {
	/** Responsibilities: _path basename_. **/
	public basename(input: string): string {
		return basename(input);
	}

	/** Responsibilities: _path delimiter access_. **/
	public delimiter(): string {
		return delimiter;
	}

	/** Responsibilities: _path directory name_. **/
	public dirname(directory: string): string {
		return dirname(directory);
	}

	/** Responsibilities: _path extension_. **/
	public extname(file: string): string {
		return extname(file);
	}

	/** Responsibilities: _absolute path classification_. **/
	public absolute(candidate: string): boolean {
		return isAbsolute(candidate);
	}

	/** Responsibilities: _path joining_. **/
	public join(...paths: string[]): string {
		return join(...paths);
	}

	/** Responsibilities: _path separator access_. **/
	public separator(): string {
		return sep;
	}

	/** Responsibilities: _relative path calculation_. **/
	public relative(from: string, to: string): string {
		if ((isAbsolute(from) && isAbsolute(to)) && !(sep === "\\" && to.includes("/"))) {
			let root_prefix = from;
			if (!from.endsWith(sep)) {
				root_prefix = `${from}${sep}`;
			}
			if (to.startsWith(root_prefix)) {
				const relative_path = to.slice(root_prefix.length);
				const canonical_path =
					(relative_path.length > 0) &&
					(!relative_path.startsWith(sep)) &&
					(!relative_path.endsWith(sep)) &&
					(!relative_path.includes(`${sep}${sep}`)) &&
					(!/(^|[\\/])\.{1,2}([\\/]|$)/u.test(relative_path));
				if (canonical_path) {
					return relative_path;
				}
			}
		}
		return relative(from, to);
	}

	/** Responsibilities: _path resolution_. **/
	public resolve(...paths: string[]): string {
		return resolve(...paths);
	}

	/** Responsibilities: _path normalization_. **/
	public normalize(value: string): string {
		return normalize(value);
	}
}
