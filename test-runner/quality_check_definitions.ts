import { DOCUMENTATION_VALIDATION_DIRECTORY, IGNORE_DIRECTORY_OPTION, TEST_RUNNER_DIRECTORY } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { GitIgnoredPaths } from "src/git_ignored_paths";
import type { NodeOperatingSystemAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { IGNORED_DIRECTORIES } from "src/rules/constants";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { QualityCheckCatalogContract } from "src/task_types";
import { CODEX_DIRECTORY, TESTS_DIRECTORY } from "test-runner/constants";
import { PythonQualityCheckDefinitions } from "test-runner/python_quality_check_definitions";
import type { QualityCheck } from "test-runner/types";
import type { ProjectPythonSourceFilePaths } from "test-runner/types";

/** Responsibilities: _quality check definition_, _language-specific check configuration_. **/
export class QualityCheckDefinitions implements QualityCheckCatalogContract {
	private readonly _project_root: string;
	private readonly _project_python_files: ProjectPythonSourceFilePaths;
	private readonly _git_ignored_paths: GitIgnoredPaths;
	private readonly _source_text: ProjectSourceIOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _recursive Python files collection_. **/
	private python_files_in(directory: string): string[] {
		const files: string[] = [];
		for (const path of this._source_text.source_paths(directory, IGNORED_DIRECTORIES)) {
			const relative_path = this._path_adapter.relative(directory, path);
			if (relative_path.split(/[\\/]/u).includes(CODEX_DIRECTORY)) {
				continue;
			}
			if (path.endsWith(".py")) {
				files.push(path);
			}
		}
		return files;
	}

	/** Responsibilities: _TypeScript quality-check files collection_. **/
	private type_script_files(): string[] {
		return [
			this._path_adapter.join(this._project_root, DOCUMENTATION_VALIDATION_DIRECTORY),
			this._path_adapter.join(this._project_root, TEST_RUNNER_DIRECTORY),
			this._path_adapter.join(this._project_root, "src"),
			this._path_adapter.join(this._project_root, TESTS_DIRECTORY),
		];
	}

	/** Responsibilities: _TypeScript lint check_. **/
	private typescript_lint(): QualityCheck {
		const runtime_adapter = new NodeRuntimeAdapter();
		const environment = runtime_adapter.environment();
		return {
			label: "TypeScript linting",
			command: "pnpm",
			args: [
				"--dir",
				this._project_root,
				"exec",
				"biome",
				"lint",
				"--reporter=summary",
				"--max-diagnostics=none",
				this._path_adapter.join(this._project_root, DOCUMENTATION_VALIDATION_DIRECTORY),
				this._path_adapter.join(this._project_root, TEST_RUNNER_DIRECTORY),
				this._path_adapter.join(this._project_root, "src"),
				this._path_adapter.join(this._project_root, "tests"),
			],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
	}

	/** Responsibilities: _TypeScript import-sorting check definition_. **/
	private typescript_import_sorting(): QualityCheck {
		const runtime_adapter = new NodeRuntimeAdapter();
		const environment = runtime_adapter.environment();
		const files = this.type_script_files();
		return {
			label: "TypeScript import sorting",
			command: "pnpm",
			args: [
				"--dir",
				this._project_root,
				"exec",
				"biome",
				"check",
				"--write",
				"--organize-imports-enabled=true",
				"--formatter-enabled=false",
				"--linter-enabled=false",
				...files,
			],
			environment,
			supports_review_options: false,
			supports_review_agent: false,
		};
	}

	/** Responsibilities: _quality-check definitions initialization_. **/
	public constructor(
		project_root: string,
		source_text: ProjectSourceIOContract,
		path_adapter: NodePathAdapterProtocol,
		operating_system: NodeOperatingSystemAdapterProtocol,
	) {
		this._project_root = project_root;
		this._source_text = source_text;
		this._path_adapter = path_adapter;
		this._git_ignored_paths = new GitIgnoredPaths(project_root, source_text, path_adapter, operating_system);
		this._project_python_files = this._git_ignored_paths.filter(this.python_files_in(project_root)).sort();
	}

	/** Responsibilities: _TypeScript quality checks exposure_. **/
	public type_script_checks(): QualityCheck[] {
		const runtime_adapter = new NodeRuntimeAdapter();
		const environment = runtime_adapter.environment();
		const files = this.type_script_files();
		return [
			this.typescript_import_sorting(),
			{
				label: "TypeScript formatting",
				command: "pnpm",
				args: ["--dir", this._project_root, "exec", "biome", "format", "--write", ...files],
				environment,
				supports_review_options: false,
				supports_review_agent: false,
			},
			{
				label: "TypeScript types and unused declarations",
				command: "pnpm",
				args: ["--dir", this._project_root, "exec", "tsc", "--noEmit"],
				environment,
				supports_review_options: false,
				supports_review_agent: false,
			},
			this.typescript_lint(),
		];
	}

	/** Responsibilities: _Python quality checks exposure_. **/
	/** Responsibilities: _repository quality checks exposure_. **/
	public repository_checks(): QualityCheck[] {
		const runtime_adapter = new NodeRuntimeAdapter();
		const environment = runtime_adapter.environment();
		return [
			{
				label: "Coding lint",
				command: "pnpm",
				args: ["--dir", this._project_root, "lint", "--", IGNORE_DIRECTORY_OPTION, CODEX_DIRECTORY],
				environment,
				supports_review_options: true,
				supports_review_agent: true,
			},
			{
				label: "Rule documentation validation",
				command: "pnpm",
				args: ["--dir", this._project_root, "validate:rule-docs"],
				environment,
				supports_review_options: false,
				supports_review_agent: false,
			},
		];
	}

	/** Responsibilities: _all quality checks exposure_. **/
	public all_checks(): QualityCheck[] {
		const type_script_checks = this.type_script_checks();
		const runtime_adapter = new NodeRuntimeAdapter();
		const python_quality_checks = new PythonQualityCheckDefinitions(
			this._project_root,
			this._project_python_files,
			this._path_adapter,
			runtime_adapter,
		);
		const python_checks = python_quality_checks.checks();
		const repository_checks = this.repository_checks();
		return [...type_script_checks, ...python_checks, ...repository_checks];
	}
}
