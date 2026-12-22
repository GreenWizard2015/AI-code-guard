import { inspect } from "node:util";
import { types as runtime_types } from "node:util";
import { deserialize } from "node:v8";
import { performance } from "node:perf_hooks";
	import { isMainThread, workerData } from "node:worker_threads";
	import type { MessagePort } from "node:worker_threads";
import type { NodeWorkerRuntimeAdapterProtocol } from "src/contracts/protocols/lint_runtime_protocols";
import type {
	TypeScriptWorkerErrorDetails,
	TypeScriptWorkerBootstrapInput,
	TypeScriptWorkerParseSnapshot,
} from "src/worker_types";
import { METRIC_KIND_FUNCTION } from "src/constants";
import {
	WORKER_CONTROL_TYPE_ERROR,
	WORKER_PORT_TYPE_ERROR,
} from "src/linting/orchestration/runtime/file_linting/constants";

/** Responsibilities: _worker runtime access_, _worker bootstrap validation_. **/
export class NodeWorkerRuntimeAdapter implements NodeWorkerRuntimeAdapterProtocol {
	/** Responsibilities: _worker bootstrap file paths_. **/
	private bootstrap_files(): string[] {
		const candidate: unknown = workerData.files;
		if (!Array.isArray(candidate)) {
			throw new TypeError("TypeScript worker bootstrap files must be an array.");
		}
		const files: string[] = [];
		for (const file of candidate) {
			if (typeof file !== "string") {
				throw new TypeError("TypeScript worker bootstrap file paths must be strings.");
			}
			files.push(file);
		}
		return files;
	}

	/** Responsibilities: _shared bootstrap control validation_. **/
	private bootstrap_control(): SharedArrayBuffer {
		const candidate: unknown = workerData.control;
		if (!runtime_types.isSharedArrayBuffer(candidate)) {
			throw new TypeError(WORKER_CONTROL_TYPE_ERROR);
		}
		return candidate;
	}

	/** Responsibilities: _worker message port validation_. **/
	private bootstrap_port(): MessagePort {
		const candidate: MessagePort = workerData.port;
		if (typeof candidate !== "object" || candidate === null) {
			throw new TypeError(WORKER_PORT_TYPE_ERROR);
		}
		if (typeof candidate.postMessage !== METRIC_KIND_FUNCTION) {
			throw new TypeError(WORKER_PORT_TYPE_ERROR);
		}
		if (typeof candidate.once !== METRIC_KIND_FUNCTION) {
			throw new TypeError(WORKER_PORT_TYPE_ERROR);
		}
		if (typeof candidate.close !== METRIC_KIND_FUNCTION) {
			throw new TypeError(WORKER_PORT_TYPE_ERROR);
		}
		return candidate;
	}

	/** Responsibilities: _worker error formatting_. **/
	public format_worker_error(error: TypeScriptWorkerErrorDetails): string {
		const worker_error = new Error(error.message);
		Object.defineProperties(worker_error, {
			name: { value: error.name, writable: true, configurable: true },
			stack: { value: error.stack, writable: true, configurable: true },
		});
		return inspect(worker_error);
	}

	/** Responsibilities: _worker snapshot restoration_. **/
	public snapshot(encoded: Uint8Array): TypeScriptWorkerParseSnapshot {
		return deserialize(encoded);
	}

	/** Responsibilities: _worker thread state_. **/
	public main_thread(): boolean {
		return isMainThread;
	}

	/** Responsibilities: _worker bootstrap boundary validation_. **/
	public bootstrap_input(): TypeScriptWorkerBootstrapInput {
		const bootstrap: unknown = workerData;
		if (typeof bootstrap !== "object" || bootstrap === null) {
			throw new TypeError("TypeScript worker bootstrap data must be an object.");
		}
		const files = this.bootstrap_files();
		const control = this.bootstrap_control();
		const port = this.bootstrap_port();
		return { files, control, port };
	}

	/** Responsibilities: _worker clock reading_. **/
	public current_time_ms(): number {
		return performance.timeOrigin + performance.now();
	}
}
