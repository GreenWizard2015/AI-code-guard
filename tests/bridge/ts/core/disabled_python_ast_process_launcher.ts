import type { ChildProcess, SpawnSyncReturns } from "node:child_process";
import type { PythonAstSpawnRequest, PythonAstSpawnSyncRequest } from "src/core/python-ast/types";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";

/** Responsibilities: _disabled process launch policy_, _forbidden launch tracking_. **/
export class DisabledPythonAstProcessLauncher implements PythonAstProcessLauncherContract {
	private _spawn_attempts = 0;
	private _spawn_sync_attempts = 0;

	/** Responsibilities: _asynchronous launch blocking_. **/
	public spawn(_request: PythonAstSpawnRequest): ChildProcess {
		this._spawn_attempts += 1;
		throw new Error("Python AST process launch was disabled in this test.");
	}

	/** Responsibilities: _synchronous launch blocking_. **/
	public spawn_sync(_request: PythonAstSpawnSyncRequest): SpawnSyncReturns<Buffer> {
		this._spawn_sync_attempts += 1;
		throw new Error("Python AST process launch was disabled in this test.");
	}

	/** Responsibilities: _asynchronous launch attempts_. **/
	public spawn_attempt_count(): number {
		return this._spawn_attempts;
	}

	/** Responsibilities: _synchronous launch attempts_. **/
	public spawn_sync_attempt_count(): number {
		return this._spawn_sync_attempts;
	}
}
