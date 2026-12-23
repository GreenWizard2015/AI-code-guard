import type { CompositionModelContract } from "src/contracts/protocols/composition_protocols";
import { CompositionModel } from "src/linting/composition/composition_model";
import type { CompositionModelOptions } from "src/linting/composition/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _composition test options_, _AST dependency binding_. **/
export class CompositionModelFixture {
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _composition model fixture dependencies_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _composition model creation_. **/
	public create_model(options: Omit<CompositionModelOptions, "ast_adapters">): CompositionModelContract {
		return new CompositionModel({ ...options, ast_adapters: this._ast_adapters });
	}
}
