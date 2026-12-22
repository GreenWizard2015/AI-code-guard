import { spawn, spawnSync } from "node:child_process";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import type { SpawnOptions, SpawnSyncOptionsWithStringEncoding, SpawnSyncReturns } from "node:child_process";
import { NODE_MODULES_DIRECTORY } from "src/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";
import { ReviewAgentHooks } from "src/core/support/task/review-agent/hooks/review_agent_hooks";
import { NodeReviewAgentChildProcess } from "src/core/support/task/review-agent/process/node/node_review_agent_child_process";
import { ReviewAgentProcess } from "src/core/support/task/review-agent/process/node/review_agent_process";
import type {
	ReviewAgentCatalogContract,
	ReviewAgentHookConfiguration,
	ReviewAgentProcessSpawnerAdapterProtocol,
} from "src/core/support/task/review-agent/protocols";
import type { ReviewAgentChildProcessContract } from "src/core/support/task/review-agent/protocols";
import { ClaudeReviewAgent } from "src/core/support/task/review-agent/providers/claude_review_agent";
import { CodexReviewAgent } from "src/core/support/task/review-agent/providers/codex_review_agent";
import { ReviewAgentCatalog } from "src/core/support/task/review-agent/providers/review_agent_catalog";
import type { IOContract } from "src/io/protocols";

/** Responsibilities: _review provider runtime_, _hook process ownership_. **/
export class TaskReviewAgentRuntime implements ReviewAgentProcessSpawnerAdapterProtocol {
	private readonly _root: string;
	private readonly _reporting_root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _review runtime configuration_. **/
	public constructor(root: string, reporting_root: string, file_io: IOContract, path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._reporting_root = reporting_root;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _review child process creation_. **/
	public spawn_child(
		command: string,
		arguments_list: readonly string[],
		options: SpawnOptions,
	): ReviewAgentChildProcessContract {
		return new NodeReviewAgentChildProcess(spawn(command, [...arguments_list], options));
	}

	/** Responsibilities: _synchronous provider process execution_. **/
	public spawn_sync(
		command: string,
		arguments_list: readonly string[],
		options: SpawnSyncOptionsWithStringEncoding,
	): SpawnSyncReturns<string> {
		return spawnSync(command, [...arguments_list], options);
	}

	/** Responsibilities: _review provider selection_. **/
	public catalog(): ReviewAgentCatalogContract {
		const process_signal = new NodeProcessSignal(process, this._file_io, process.platform);
		const review_process = new ReviewAgentProcess({
			file_io: this._file_io,
			spawner: this,
			platform: process.platform,
			process_signal,
			path_adapter: this._path_adapter,
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		return new ReviewAgentCatalog(
			[
				new CodexReviewAgent(review_process),
				new CodexReviewAgent(review_process, "cx"),
				new CodexReviewAgent(review_process, "cxa"),
				new ClaudeReviewAgent(review_process),
			],
			this._file_io,
			this._path_adapter,
			this._reporting_root,
		);
	}

	/** Responsibilities: _review hook execution configuration_. **/
	public hook_configuration(): ReviewAgentHookConfiguration {
		const command = this._path_adapter.join(this._reporting_root, NODE_MODULES_DIRECTORY, ".bin", "tsx");
		const file = this._path_adapter.join(this._reporting_root, "src", "core", "support", "task", "agent-hooks.ts");
		const process_signal = new NodeProcessSignal(process, this._file_io, process.platform);
		const review_process = new ReviewAgentProcess({
			file_io: this._file_io,
			spawner: this,
			platform: process.platform,
			process_signal,
			path_adapter: this._path_adapter,
			unique_token_adapter: new NodeCryptoAdapter(),
		});
		return { command, file, hooks: new ReviewAgentHooks(this._root, command, file, review_process) };
	}
}
