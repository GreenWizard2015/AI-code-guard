import type { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import type { NodeCryptoAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _Python worker session registry_, _lease scenario_. **/
export class PythonAstWorkerRegistryLeaseFixture {
	private readonly _bridge: PythonAstBridge;
	private readonly _registry: PythonAstWorkerRegistry;

	/** Responsibilities: _worker lease dependency injection_. **/
	public constructor(
		process_launcher: PythonAstProcessLauncherContract,
		path_adapter: NodePathAdapterProtocol,
		crypto_adapter: NodeCryptoAdapterProtocol,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
		node_runtime_adapter: NodeRuntimeAdapter,
	) {
		this._bridge = new PythonAstBridge({
			process_launcher,
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter,
			path_adapter,
			crypto_adapter,
			unique_token_adapter,
		});
		this._registry = new PythonAstWorkerRegistry(node_runtime_adapter, process_launcher, unique_token_adapter);
	}

	/** Responsibilities: _surviving worker AST results_. **/
	public async ast_names_after_peer_close(): Promise<string[]> {
		const first = this._registry.worker_session(this._bridge.worker_arguments(), this._bridge.worker_options());
		const second_options = { ...this._bridge.worker_options(), cwd: `${process.cwd()}/src` };
		const second = this._registry.worker_session(this._bridge.worker_arguments(), second_options);
		try {
			await first.close();
			const batch = second.worker().batch("surviving-lease", new Map([["second.py", "value = 2\n"]]));
			const result = batch.result();
			return [...result.asts.keys()];
		} finally {
			await second.close();
		}
	}
}
