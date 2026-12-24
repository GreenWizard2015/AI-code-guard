import type { Buffer as NodeBuffer } from "node:buffer";
import type { ChildProcess, SpawnSyncReturns } from "node:child_process";
import { PYTHON_PROCESS_COMMAND_REQUIRED_MESSAGE } from "src/core/python-ast/constants";
import type { CallableSpawnProcess, CallableSpawnSynchronousProcess } from "src/core/python-ast/types";
import type { PythonAstSpawnRequest, PythonAstSpawnSyncRequest } from "src/core/python-ast/types";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";

/** Responsibilities: _Node Python process launching_, _command validation_. **/
export class NodePythonAstProcessLauncher implements PythonAstProcessLauncherContract {
	private readonly _spawn: CallableSpawnProcess;
	private readonly _spawn_sync: CallableSpawnSynchronousProcess;

	/** Responsibilities: _Node process function dependencies_. **/
	public constructor(spawn_process: CallableSpawnProcess, spawn_sync_process: CallableSpawnSynchronousProcess) {
		this._spawn = spawn_process;
		this._spawn_sync = spawn_sync_process;
	}

	/** Responsibilities: _asynchronous Python process launch_. **/
	public spawn(request: PythonAstSpawnRequest): ChildProcess {
		if (request.command.trim().length === 0) {
			throw new Error(PYTHON_PROCESS_COMMAND_REQUIRED_MESSAGE);
		}
		return this._spawn(request.command, request.arguments_list, request.options);
	}

	/** Responsibilities: _synchronous Python process launch_. **/
	public spawn_sync(request: PythonAstSpawnSyncRequest): SpawnSyncReturns<NodeBuffer> {
		if (request.command.trim().length === 0) {
			throw new Error(PYTHON_PROCESS_COMMAND_REQUIRED_MESSAGE);
		}
		return this._spawn_sync(request.command, request.arguments_list, request.options);
	}
}
