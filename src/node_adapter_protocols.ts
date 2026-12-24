import type { Buffer as NodeBuffer } from "node:buffer";
import type process_api from "node:process";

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

/** Responsibilities: _Node process access_, _process environment_, _process output_. **/
export interface NodeProcessAdapterProtocol {
	arguments(): readonly string[];
	working_directory(): string;
	id(): number;
	platform(): typeof process_api.platform;
	environment(): typeof process_api.env;
	running(process_id: number): boolean;
	kill(process_id: number, signal: number): boolean;
	once_exit(listener: CallableProcessExitListener): void;
	terminate(status: number): never;
	stdout_stream(): typeof process_api.stdout;
	stderr_stream(): typeof process_api.stderr;
	stdout_write(text: string): void;
	stderr_write(text: string): void;
}

export type ReviewAgentTerminationSignal = "SIGTERM" | "SIGKILL";
export type CallableProcessExitListener = () => void;

/** Responsibilities: _UTF-8 buffer creation_, _UTF-8 byte-length calculation_. **/
export interface BufferAdapterProtocol {
	from(value: string, encoding: "utf8"): NodeBuffer;
	byte_length(value: string, encoding: "utf8"): number;
}

/** Responsibilities: _JSON text decoding_, _JSON value encoding_. **/
export interface JsonAdapterProtocol {
	decode<Value>(text: string): Value;
	encode<Value>(value: Value): string;
}

/** Responsibilities: _console output_. **/
export interface ConsoleAdapterProtocol {
	log(message: string): void;
	error(error_message: string): void;
	warn(warning_message: string): void;
}

/** Responsibilities: _numeric rounding_. **/
export interface NodeMathRoundingAdapterProtocol {
	floor(value: number): number;
	ceil(value: number): number;
}

/** Responsibilities: _numeric extrema_. **/
export interface NodeMathExtremaAdapterProtocol {
	max(...values: number[]): number;
	min(...values: number[]): number;
}

/** Responsibilities: _random value generation_. **/
export interface NodeRandomValueAdapterProtocol {
	random(): number;
}

/** Responsibilities: _math adapter composition_. **/
export interface MathAdapterProtocol
	extends NodeMathRoundingAdapterProtocol,
		NodeMathExtremaAdapterProtocol,
		NodeRandomValueAdapterProtocol {}

/** Responsibilities: _Node runtime composition_. **/
export interface NodeRuntimeAdapterProtocol
	extends NodeProcessAdapterProtocol,
		BufferAdapterProtocol,
		JsonAdapterProtocol,
		ConsoleAdapterProtocol {}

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
