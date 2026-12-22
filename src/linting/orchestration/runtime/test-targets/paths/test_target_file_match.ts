import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { TestTargetDeclarationPath } from "src/linting/orchestration/runtime/test-targets/paths/test_target_declaration_path";
import type { TestFileOrganizationPathContract, TestTargetFileMatchContract } from "src/testing_protocols";

/** Responsibilities: _test file target matching_, _package root comparison_. **/
export class TestTargetFileMatch implements TestTargetFileMatchContract {
	private readonly _package_root: readonly string[];
	private readonly _module_root: readonly string[];
	private readonly _module_paths: readonly (readonly string[])[];

	/** Responsibilities: _nested package target matching_. **/
	private matches_package_root(): boolean {
		for (const module_path of this._module_paths) {
			if (module_path.length < this._package_root.length) {
				continue;
			}
			let matches = true;
			for (let index = 0; index < this._package_root.length; index += 1) {
				if (module_path[index] !== this._package_root[index]) {
					matches = false;
					break;
				}
			}
			if (matches) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _module segment comparison_. **/
	private module_match_at(module_path: readonly string[], start: number): boolean {
		for (let index = 0; index < this._module_root.length; index += 1) {
			if (module_path[start + index] !== this._module_root[index]) {
				return false;
			}
		}
		return this._module_root.length > 0;
	}

	/** Responsibilities: _module path search_. **/
	private contains_module(module_path: readonly string[]): boolean {
		for (let start = 0; start + this._module_root.length <= module_path.length; start += 1) {
			if (this.module_match_at(module_path, start)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _source module target matching_. **/
	private matches_module_root(): boolean {
		for (const module_path of this._module_paths) {
			if (this.contains_module(module_path)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _test target request initialization_. **/
	public constructor(
		project_root: string,
		declaration_path: string,
		test_file: TestFileOrganizationPathContract,
		path_adapter: NodePathAdapterProtocol,
	) {
		const declaration = new TestTargetDeclarationPath(project_root, declaration_path, path_adapter);
		this._package_root = declaration.nested_package_root();
		this._module_root = declaration.source_module_root();
		this._module_paths = test_file.module_paths();
	}

	/** Responsibilities: _test file target decision_. **/
	public matches(): boolean {
		if (this._package_root.length > 0) {
			return this.matches_package_root();
		}
		return this.matches_module_root();
	}
}
