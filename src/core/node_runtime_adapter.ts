import type { CallableProcessExitListener, NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _Node process access_, _process environment_, _process output_. **/
export class NodeRuntimeAdapter implements NodeRuntimeAdapterProtocol {
	/** Responsibilities: _process arguments_. **/
	public arguments(): readonly string[] {
		return process.argv;
	}

	/** Responsibilities: _working directory_. **/
	public working_directory(): string {
		return process.cwd();
	}

	/** Responsibilities: _process identity_. **/
	public id(): number {
		return process.pid;
	}

	/** Responsibilities: _process platform_. **/
	public platform(): typeof process.platform {
		return process.platform;
	}

	/** Responsibilities: _process environment_. **/
	public environment(): typeof process.env {
		return process.env;
	}

	/** Responsibilities: _process liveness_. **/
	public running(process_id: number): boolean {
		try {
			process.kill(process_id, 0);
			return true;
		} catch (error) {
			const descriptor = Object.getOwnPropertyDescriptor(new Object(error), "code");
			if (descriptor === undefined || typeof descriptor.value !== "string") {
				throw error;
			}
			if (descriptor.value === "EPERM") {
				return true;
			}
			if (descriptor.value === "ESRCH") {
				return false;
			}
			throw error;
		}
	}

	/** Responsibilities: _process signaling_. **/
	public kill(process_id: number, signal: number): boolean {
		return process.kill(process_id, signal);
	}

	/** Responsibilities: _process exit notification_. **/
	public once_exit(listener: CallableProcessExitListener): void {
		process.once("exit", listener);
	}

	/** Responsibilities: _process termination_. **/
	public terminate(status: number): never {
		return process.exit(status);
	}

	/** Responsibilities: _standard output stream_. **/
	public stdout_stream(): typeof process.stdout {
		return process.stdout;
	}

	/** Responsibilities: _standard error stream_. **/
	public stderr_stream(): typeof process.stderr {
		return process.stderr;
	}

	/** Responsibilities: _standard output_. **/
	public stdout_write(output_text: string): void {
		process.stdout.write(output_text);
	}

	/** Responsibilities: _standard error_. **/
	public stderr_write(error_text: string): void {
		process.stderr.write(error_text);
	}

	/** Responsibilities: _UTF-8 buffer creation_. **/
	public from(value: string, encoding: "utf8"): Buffer {
		return Buffer.from(value, encoding);
	}

	/** Responsibilities: _UTF-8 byte length_. **/
	public byte_length(value: string, encoding: "utf8"): number {
		return Buffer.byteLength(value, encoding);
	}

	/** Responsibilities: _JSON decoding_. **/
	public decode<Value>(json_text: string): Value {
		return JSON.parse(json_text);
	}

	/** Responsibilities: _JSON encoding_. **/
	public encode<Value>(value: Value): string {
		const serialized = JSON.stringify(value);
		if (serialized === undefined) {
			throw new TypeError("Value has no JSON representation.");
		}
		return serialized;
	}

	/** Responsibilities: _console output_. **/
	public log(message: string): void {
		console.log(message);
	}

	/** Responsibilities: _console errors_. **/
	public error(error_message: string): void {
		console.error(error_message);
	}

	/** Responsibilities: _console warnings_. **/
	public warn(warning_message: string): void {
		console.warn(warning_message);
	}
}
