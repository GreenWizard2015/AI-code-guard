import type { ProjectContextAdapters } from "src/core/context/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { ProjectContextFixtureCryptoContract } from "tests/core/types";

/** Responsibilities: _project context adapters_, _test dependency assembly_. **/
export class ProjectContextAdapterFixture {
	private readonly _adapters: Omit<ProjectContextAdapters, "node_runtime_adapter">;

	/** Responsibilities: _fixture dependency initialization_. **/
	public constructor(
		node_crypto_adapter: ProjectContextFixtureCryptoContract,
		node_path_adapter: NodePathAdapterProtocol,
		typescript_ast_adapters: TypeScriptAstAdapters,
	) {
		const ast_dependencies = typescript_ast_adapters.dependencies();
		this._adapters = {
			node_crypto_adapter,
			unique_token_adapter: node_crypto_adapter,
			node_path_adapter,
			typescript_ast_adapters: ast_dependencies,
			traversal_adapter: ast_dependencies.compiler.traversal,
		};
	}

	/** Responsibilities: _project context adapter value_. **/
	public adapters(): ProjectContextAdapters {
		return { ...this._adapters, node_runtime_adapter: new NodeRuntimeAdapter() };
	}
}
