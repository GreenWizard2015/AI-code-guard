import { runInNewContext } from "node:vm";
import { PYTHON_AST_WORKER_REGISTRIES } from "src/core/python-ast/constants";
import type { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import type { PythonAstWorkerRegistryEntry } from "src/core/python-ast/types";
import type { NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { PythonAstWorkerVmScenarioResult } from "tests/e2e/core/python-ast/types";

/** Responsibilities: _VM worker execution_, _registry lease observation_. **/
export class PythonAstWorkerVmScenario {
	/** Responsibilities: _VM worker lifecycle_. **/
	public async run(
		bridge: PythonAstBridge,
		process_launcher: PythonAstProcessLauncherContract,
		unique_token_adapter: NodeUniqueTokenAdapterProtocol,
		node_runtime_adapter: NodeRuntimeAdapterProtocol,
	): Promise<PythonAstWorkerVmScenarioResult> {
		const main_registry = new PythonAstWorkerRegistry(node_runtime_adapter, process_launcher, unique_token_adapter);
		const main_session = main_registry.worker_session(bridge.worker_arguments(), bridge.worker_options());
		let vm_session: ReturnType<PythonAstWorkerRegistry["worker_session"]> | undefined;
		try {
			const vm_result = runInNewContext(
				[
					"const session = new PythonAstWorkerRegistry(process_adapter, process_launcher, unique_token_adapter).worker_session(worker_arguments, worker_options);",
					"const worker = session.worker();",
					'const parsed = worker.batch("separate-vm", new Map().set("second.py", "def second(value):\\n    return value\\n")).result();',
					"({ batch_id: parsed.batch_id, files: [...parsed.asts.keys()], session })",
				].join("\n"),
				{
					process_adapter: node_runtime_adapter,
					process_launcher,
					unique_token_adapter,
					PythonAstWorkerRegistry,
					worker_arguments: bridge.worker_arguments(),
					worker_options: bridge.worker_options(),
				},
			);
			vm_session = vm_result.session;
			const worker_registry = PYTHON_AST_WORKER_REGISTRIES.get(node_runtime_adapter);
			const registry_key = JSON.stringify([bridge.worker_arguments(), bridge.worker_options()]);
			let shared_entry: PythonAstWorkerRegistryEntry | undefined;
			if (worker_registry !== undefined) {
				shared_entry = worker_registry.get(registry_key);
			}
			return {
				batch_id: vm_result.batch_id,
				files: vm_result.files,
				worker_shared: shared_entry !== undefined && shared_entry.leases.size === 2,
			};
		} finally {
			if (vm_session !== undefined) {
				await vm_session.close();
			}
			await main_session.close();
		}
	}
}
