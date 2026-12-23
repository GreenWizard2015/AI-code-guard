import type {
	DocumentationExample,
	DocumentationExampleExecutorContract,
	DocumentationExampleLintContract,
	ExampleKind,
	RuleDocumentationDocument,
} from "documentation_validation/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

/** Responsibilities: _documentation example group dependencies_. **/
export type DocumentationExampleGroupOptions = {
	readonly document: RuleDocumentationDocument;
	readonly kind: ExampleKind;
	readonly examples: readonly DocumentationExample[];
	readonly lint_runner: DocumentationExampleLintContract;
	readonly executor: DocumentationExampleExecutorContract;
	readonly path_adapter: NodePathAdapterProtocol;
};
