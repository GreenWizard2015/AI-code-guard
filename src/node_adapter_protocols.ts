/** Responsibilities: _operating system directories_, _Git configuration paths_. **/
export interface NodeOperatingSystemAdapterProtocol {
	home_directory(): string;
	git_config_directory(): string;
	git_config_file(file_name: string): string;
	temporary_directory_root(): string;
}

/** Responsibilities: _Node path operations_. **/
export interface NodePathAdapterProtocol {
	basename(input: string): string;
	delimiter(): string;
	dirname(directory: string): string;
	extname(file: string): string;
	absolute(candidate: string): boolean;
	join(...paths: string[]): string;
	separator(): string;
	relative(from: string, to: string): string;
	resolve(...paths: string[]): string;
	normalize(value: string): string;
}

/** Responsibilities: _cryptographic identity operations_. **/
export interface NodeCryptoAdapterProtocol {
	digest_text(parts: Iterable<string>): string;
	digest_bytes(parts: Iterable<Uint8Array>): string;
}

/** Responsibilities: _unique process identity generation_. **/
export interface NodeUniqueTokenAdapterProtocol {
	unique_token(): string;
}

/** Responsibilities: _Node crypto identity operations_, _unique token operations_. **/
export interface NodeCryptoTokenAdapterProtocol extends NodeCryptoAdapterProtocol, NodeUniqueTokenAdapterProtocol {}

/** Responsibilities: _Node URL operations_. **/
export interface NodeUrlAdapterProtocol {
	resolve_file_path(module_url: string, relative_path: string): string;
	file_path(url: string): string;
	file_url(path: string): string;
}

/** Responsibilities: _Node platform paths_, _module URL conversion_. **/
export interface NodePlatformRuntimeAdapterProtocol
	extends NodeOperatingSystemAdapterProtocol,
		NodeUrlAdapterProtocol {}
