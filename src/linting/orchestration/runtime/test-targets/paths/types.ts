import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { TestPathCheckerContract } from "src/testing_protocols";

/** Responsibilities: _test file organization path dependencies_. **/
export type TestFileOrganizationPathOptions = {
	readonly project_root: string;
	readonly path_checker: TestPathCheckerContract;
	readonly file: string;
	readonly test_path_syntax: TestPathSyntaxContract;
	readonly test_scope_directories: ReadonlySet<string>;
	readonly path_adapter: NodePathAdapterProtocol;
};
