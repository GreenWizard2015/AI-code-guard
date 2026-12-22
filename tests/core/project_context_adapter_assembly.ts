import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ProjectContextAdapters } from "src/core/context/types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";

/** Responsibilities: _project context adapters_, _test composition_. **/
export class ProjectContextAdapterAssembly implements ProjectContextAdapterAssemblyAdapterProtocol {
	/** Responsibilities: _fresh project context adapters_. **/
	public adapters(): ProjectContextAdapters {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		return adapter_fixture.adapters();
	}
}
