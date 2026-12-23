import { TestTargetFileMatch } from "src/linting/orchestration/runtime/test-targets/paths/test_target_file_match";
import type { TestTargetSourceOptions } from "src/linting/test-target-imports/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type {
	TestFileOrganizationContract,
	TestTargetImportResolverContract,
	TestTargetSourceContract,
} from "src/testing_protocols";
import type { TestTargetImport } from "src/types";

/** Responsibilities: _test import ownership_, _production target matching_. **/
export class TestTargetSource implements TestTargetSourceContract {
	private readonly _file: string;
	private readonly _imports: readonly TestTargetImport[];
	private readonly _python: boolean;
	private readonly _project_root: string;
	private readonly _test_file_organization: TestFileOrganizationContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _field initialization_. **/
	public constructor(options: TestTargetSourceOptions) {
		this._file = options.file;
		this._imports = options.imports;
		this._python = options.python;
		this._project_root = options.project_root;
		this._test_file_organization = options.test_file_organization;
		this._path_adapter = options.path_adapter;
	}

	/** Responsibilities: _test import resolution_. **/
	public matching_target_paths(resolver: TestTargetImportResolverContract): string[] {
		const matching_paths = new Set<string>();
		for (const imported_target of this._imports) {
			for (const declaration_path of resolver.declaration_paths(this._file, [imported_target], this._python)) {
				const test_file = this._test_file_organization.for_file(this._file);
				const match = new TestTargetFileMatch(this._project_root, declaration_path, test_file, this._path_adapter);
				if (match.matches()) {
					matching_paths.add(declaration_path);
				}
			}
		}
		const ordered_paths = Array.from(matching_paths);
		ordered_paths.sort();
		return ordered_paths;
	}

	/** Responsibilities: _test target match result_. **/
	public matches_target(resolver: TestTargetImportResolverContract): boolean {
		return this.matching_target_paths(resolver).length > 0;
	}
}
