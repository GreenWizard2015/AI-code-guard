import { spawn, spawnSync } from "node:child_process";
import type { SpawnOptions, SpawnSyncOptionsWithStringEncoding, SpawnSyncReturns } from "node:child_process";
import { NODE_MODULES_DIRECTORY } from "src/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { NodeProcessSignal } from "src/core/support/task/node_process_signal";
import { ReviewAgentHooks } from "src/core/support/task/review-agent/hooks/review_agent_hooks";
import { NodeReviewAgentChildProcess } from "src/core/support/task/review-agent/process/node/node_review_agent_child_process";
import { ReviewAgentProcess } from "src/core/support/task/review-agent/process/node/review_agent_process";
import type {
	CallableReviewAgentTimerAction,
	CallableReviewAgentTimerCancellation,
	ReviewAgentCatalogContract,
	ReviewAgentHookConfiguration,
	ReviewAgentProcessContract,
	ReviewAgentProcessSpawnerAdapterProtocol,
	ReviewAgentRuntimeAdapterProtocol,
} from "src/core/support/task/review-agent/protocols";
import type { ReviewAgentChildProcessContract } from "src/core/support/task/review-agent/protocols";
import { ClaudeReviewAgent } from "src/core/support/task/review-agent/providers/claude_review_agent";
import { CodexReviewAgent } from "src/core/support/task/review-agent/providers/codex_review_agent";
import { ReviewAgentCatalog } from "src/core/support/task/review-agent/providers/review_agent_catalog";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _review provider runtime_, _hook process ownership_. **/
export class TaskReviewAgentRuntime
	implements ReviewAgentProcessSpawnerAdapterProtocol, ReviewAgentRuntimeAdapterProtocol
{
	private readonly _root: string;
	private readonly _reporting_root: string;
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _review process configuration_. **/
	private review_process(): ReviewAgentProcessContract {
		const node_process_adapter = new NodeRuntimeAdapter();
		const process_signal = new NodeProcessSignal(
			new NodeRuntimeAdapter(),
			this._file_io,
			node_process_adapter.platform(),
		);
		return new ReviewAgentProcess({
			file_io: this._file_io,
			spawner: this,
			platform: node_process_adapter.platform(),
			process_signal,
			path_adapter: this._path_adapter,
			unique_token_adapter: new NodeCryptoAdapter(),
			runtime_adapter: this,
		});
	}

	/** Responsibilities: _review runtime configuration_. **/
	public constructor(root: string, reporting_root: string, file_io: IOContract, path_adapter: NodePathAdapterProtocol) {
		this._root = root;
		this._reporting_root = reporting_root;
		this._file_io = file_io;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _system time lookup_. **/
	public now_ms(): number {
		return Date.now();
	}

	/** Responsibilities: _review-agent timer scheduling_. **/
	public schedule(callback: CallableReviewAgentTimerAction, delay_ms: number): CallableReviewAgentTimerCancellation {
		const timer = setTimeout(callback, delay_ms);
		return () => clearTimeout(timer);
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
		const review_process = this.review_process();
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
		const review_process = this.review_process();
		return { command, file, hooks: new ReviewAgentHooks(this._root, command, file, review_process) };
	}
}
