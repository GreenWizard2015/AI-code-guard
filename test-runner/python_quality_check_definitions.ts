import { NODE_MODULES_DIRECTORY } from "src/constants";
import type { NodePathAdapterProtocol, NodeRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import {
	MIN_CONFIDENCE_ARGUMENT,
	MYPYPATH_VARIABLE,
	PYTHON_BRIDGE_DIRECTORY,
	PYTHON_TEST_DIRECTORY,
	RUFF_CONFLICTING_RULES,
	RUFF_IGNORE_ARGUMENT,
	RUFF_ISOLATED_ARGUMENT,
	RUFF_LINE_LENGTH_CONFIGURATION,
	RUFF_PER_FILE_IGNORE_ARGUMENT,
	RUFF_SELECT_ARGUMENT,
	RUFF_TEST_PRIVATE_MEMBER_ACCESS_IGNORES,
} from "test-runner/constants";
import type { PythonUnusedChecks, QualityCheck } from "test-runner/types";
import type { ProjectPythonSourceFilePaths } from "test-runner/types";

/** Responsibilities: _Python formatting checks_, _Python static analysis checks_. **/
export class PythonQualityCheckDefinitions {
	private readonly _project_root: string;
	private readonly _project_python_files: ProjectPythonSourceFilePaths;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _runtime_adapter: NodeRuntimeAdapterProtocol;

	/** Responsibilities: _Mypy path configuration_. **/
	private mypy_path(): string[] {
		const process_environment = this._runtime_adapter.environment();
		const configured_path = process_environment[MYPYPATH_VARIABLE];
		if (configured_path === undefined) {
			return [];
		}
		return configured_path.split(this._path_adapter.delimiter());
	}

	/** Responsibilities: _Python unused tool checks_. **/
	private unused_tool_checks(): PythonUnusedChecks {
		const environment = this._runtime_adapter.environment();
		const unused_imports: QualityCheck = {
			label: "Python unused imports and names",
			command: "python3",
			args: ["-m", "pyflakes", ...this._project_python_files],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
		const unused_declarations: QualityCheck = {
			label: "Python unused functions and classes",
			command: "vulture",
			args: [...this._project_python_files, "--exclude", NODE_MODULES_DIRECTORY, MIN_CONFIDENCE_ARGUMENT, "80"],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
		return { imports: unused_imports, declarations: unused_declarations };
	}

	/** Responsibilities: _Python formatting check_. **/
	private formatting_check(): QualityCheck {
		const environment = this._runtime_adapter.environment();
		return {
			label: "Python formatting",
			command: "python3",
			args: ["-m", "black", "--line-length", "120", ...this._project_python_files],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
	}

	/** Responsibilities: _Python Ruff check_. **/
	private ruff_check(): QualityCheck {
		const environment = this._runtime_adapter.environment();
		return {
			label: "Ruff Python linting",
			command: "python3",
			args: [
				"-m",
				"ruff",
				"check",
				RUFF_ISOLATED_ARGUMENT,
				"--config",
				RUFF_LINE_LENGTH_CONFIGURATION,
				RUFF_SELECT_ARGUMENT,
				"ALL",
				"--extend-select",
				"ARG",
				RUFF_IGNORE_ARGUMENT,
				RUFF_CONFLICTING_RULES,
				RUFF_PER_FILE_IGNORE_ARGUMENT,
				RUFF_TEST_PRIVATE_MEMBER_ACCESS_IGNORES,
				...this._project_python_files,
			],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
	}

	/** Responsibilities: _Python type check_. **/
	private type_check(): QualityCheck {
		const bridge_directory = this._path_adapter.join(this._project_root, PYTHON_BRIDGE_DIRECTORY);
		const test_support_directory = this._path_adapter.join(this._project_root, PYTHON_TEST_DIRECTORY);
		const mypy_path_entries = this.mypy_path().filter(Boolean);
		mypy_path_entries.push(bridge_directory, test_support_directory);
		const mypy_path = mypy_path_entries.join(this._path_adapter.delimiter());
		const environment = this._runtime_adapter.environment();
		return {
			label: "Python type checking",
			command: "python3",
			args: [
				"-m",
				"mypy",
				"--strict",
				"--extra-checks",
				"--warn-unreachable",
				"--explicit-package-bases",
				...this._project_python_files,
			],
			environment: { ...environment, MYPYPATH: mypy_path },
			supports_review_options: false,
			supports_review_agent: false,
		};
	}

	/** Responsibilities: _Python quality check definitions_. **/
	public constructor(
		project_root: string,
		project_python_files: ProjectPythonSourceFilePaths,
		path_adapter: NodePathAdapterProtocol,
		runtime_adapter: NodeRuntimeAdapterProtocol,
	) {
		this._project_root = project_root;
		this._project_python_files = project_python_files;
		this._path_adapter = path_adapter;
		this._runtime_adapter = runtime_adapter;
	}

	/** Responsibilities: _Python formatting checks_. **/
	public formatting_checks(): QualityCheck[] {
		return [this.formatting_check()];
	}

	/** Responsibilities: _Python quality checks_. **/
	public checks(): QualityCheck[] {
		const formatting_checks = this.formatting_checks();
		const unused_tools = this.unused_tool_checks();
		const analysis_checks = [this.ruff_check(), unused_tools.imports, this.type_check(), unused_tools.declarations];
		return [...formatting_checks, ...analysis_checks];
	}
}
