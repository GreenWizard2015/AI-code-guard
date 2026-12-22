import { DocumentationExampleSandbox } from "documentation_validation/sandbox/documentation_example_sandbox";
import type {
	DocumentationAssertAdapterProtocol,
	DocumentationExampleOutputContract,
} from "documentation_validation/protocols";
import type { TypeScriptExampleVmAdapterProtocol } from "documentation_validation/sandbox/types";
import type { CallableDocumentationPythonProcessRunner } from "documentation_validation/types";
import type { ProjectContextAdapters } from "src/core/context/types";

/** Responsibilities: _test sandbox dependencies_, _sandbox construction_. **/
export class DocumentationExampleSandboxFixture {
	private readonly _vm_adapter: TypeScriptExampleVmAdapterProtocol;
	private readonly _assertions: DocumentationAssertAdapterProtocol;

	/** Responsibilities: _test sandbox adapter setup_. **/
	public constructor(
		vm_adapter: TypeScriptExampleVmAdapterProtocol,
		assertions: DocumentationAssertAdapterProtocol,
	) {
		this._vm_adapter = vm_adapter;
		this._assertions = assertions;
	}

	/** Responsibilities: _sandbox dependency assembly_. **/
	public create(
		python_runner: CallableDocumentationPythonProcessRunner,
		output_capture: DocumentationExampleOutputContract,
		context_adapters: ProjectContextAdapters,
	): DocumentationExampleSandbox {
		return new DocumentationExampleSandbox(
			python_runner,
			output_capture,
			context_adapters.typescript_ast_adapters,
			this._vm_adapter,
			this._assertions,
		);
	}
}
