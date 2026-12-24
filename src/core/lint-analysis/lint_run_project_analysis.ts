import { PYTHON_LANGUAGE } from "src/constants";
import type {
	CollectEnvironmentViolationsRequest,
	DirectoryAnalysisData,
	DirectoryDiagnosticDuplicateContext,
	LintRunProjectAnalysisOptions,
	UnusedCodeScannerContract,
} from "src/core/lint-analysis/types";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { IOContract } from "src/io/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import type { LintRunInventory, LintRunState } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import { DirectoryRules } from "src/rules/directory_rules";
import type { TextFileDiscoveryContract } from "src/runtime_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _directory diagnostics_, _environment diagnostics_, _duplicate suppression_. **/
export class LintRunProjectAnalysis {
	private readonly _file_io: IOContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _text_files: TextFileDiscoveryContract;
	private readonly _unused_code: UnusedCodeScannerContract;

	/** Responsibilities: _selection completeness_. **/
	private complete_selection(inventory: LintRunInventory, repo_root: string): boolean {
		const ignored_files = inventory.ignored_files;
		const project_files = inventory.project_files.filter((file) => !ignored_files.has(file));
		const selected_files = inventory.files.filter((file) => !ignored_files.has(file));
		if (project_files.length !== selected_files.length) {
			return false;
		}
		const selected_paths = new Set(
			selected_files.map((file) => this._path_adapter.resolve(repo_root, file).replaceAll("\\", "/")),
		);
		return project_files.every((file) =>
			selected_paths.has(this._path_adapter.resolve(repo_root, file).replaceAll("\\", "/")),
		);
	}

	/** Responsibilities: _directory analysis data assembly_. **/
	private directory_analysis_data(state: LintRunState): DirectoryAnalysisData {
		const files = state.inventory.files.filter((file) => !state.inventory.ignored_files.has(file));
		const records = new Map(files.map((file) => [file, state.context.source_record(file)] as const));
		return {
			files,
			class_counts: new Map(
				Array.from(records, ([file, record]) => [file, record.normalized_ast.source.classes] as const),
			),
			source_asts: new Map(Array.from(records, ([file, record]) => [file, record.normalized_ast] as const)),
		};
	}

	/** Responsibilities: _duplicate diagnostic consumption_. **/
	private consumes_duplicate(diagnostic: ViolationContract, context: DirectoryDiagnosticDuplicateContext): boolean {
		const json_adapter = new NodeRuntimeAdapter();
		const canonical_file = this._path_adapter.resolve(context.diagnostic_root, diagnostic.file()).replaceAll("\\", "/");
		const key = json_adapter.encode([canonical_file, diagnostic.rule_id(), diagnostic.scope_category()]);
		const remaining_count = context.remaining_counts.get(key);
		if (remaining_count === undefined || remaining_count === 0) {
			return false;
		}
		context.remaining_counts.set(key, remaining_count - 1);
		return true;
	}

	/** Responsibilities: _directory diagnostic occurrence indexing_. **/
	private directory_duplicate_counts(
		diagnostics: readonly ViolationContract[],
		diagnostic_root: string,
	): Map<string, number> {
		const json_adapter = new NodeRuntimeAdapter();
		const counts = new Map<string, number>();
		for (const diagnostic of diagnostics) {
			const canonical_file = this._path_adapter.resolve(diagnostic_root, diagnostic.file()).replaceAll("\\", "/");
			const key = json_adapter.encode([canonical_file, diagnostic.rule_id(), diagnostic.scope_category()]);
			const count = counts.get(key) ?? 0;
			counts.set(key, count + 1);
		}
		return counts;
	}

	/** Responsibilities: _unused Python symbol filtering_. **/
	private unused_python(request: CollectEnvironmentViolationsRequest): ViolationContract[] {
		if (!request.cache.global_enabled && !request.cache.project_analysis_rules) {
			return [];
		}
		const target_files = new Set(
			request.inventory.files.map((file) =>
				this._path_adapter.relative(request.environment_root, file).replaceAll("\\", "/"),
			),
		);
		const python_files = request.project_context
			.files()
			.filter((source) => source.language === PYTHON_LANGUAGE)
			.map((source) => this._path_adapter.resolve(request.environment_root, source.relative_path));
		return this._unused_code
			.collect_scanner_violations(request.environment_root, request.source_scanner, python_files)
			.filter((violation) => target_files.has(violation.file().replaceAll("\\", "/")));
	}

	/** Responsibilities: _project analysis initialization_. **/
	public constructor(options: LintRunProjectAnalysisOptions) {
		this._file_io = options.file_io;
		this._path_adapter = options.path_adapter;
		this._text_files = options.text_files;
		this._unused_code = options.unused_code;
	}

	/** Responsibilities: _directory diagnostics collection_. **/
	public collect_directory(state: LintRunState, timer: LintStageTimerContract): ViolationContract[] {
		return timer.measure("directory-analysis", () => {
			if (!this.complete_selection(state.inventory, state.repo_root)) {
				return [];
			}
			const data = this.directory_analysis_data(state);
			const rules = new DirectoryRules(
				this._file_io,
				state.context.source_io(),
				this._path_adapter,
				new NodePlatformAdapter(),
			);
			return rules.collect_directory_violations(data.files, state.repo_root, data.class_counts, data.source_asts, {
				virtual_project: state.cache.virtual_project,
				files: state.inventory.files,
			});
		});
	}

	/** Responsibilities: _file diagnostic duplicate filtering_. **/
	public without_duplicates(
		file_diagnostics: readonly ViolationContract[],
		directory_diagnostics: readonly ViolationContract[],
		diagnostic_root: string,
	): ViolationContract[] {
		const duplicate_context: DirectoryDiagnosticDuplicateContext = {
			diagnostic_root,
			remaining_counts: this.directory_duplicate_counts(directory_diagnostics, diagnostic_root),
		};
		const retained: ViolationContract[] = [];
		for (const diagnostic of file_diagnostics) {
			if (!this.consumes_duplicate(diagnostic, duplicate_context)) {
				retained.push(diagnostic);
			}
		}
		return retained;
	}

	/** Responsibilities: _environment diagnostic collection_. **/
	public collect_environment(request: CollectEnvironmentViolationsRequest): ViolationContract[] {
		if (request.environment_root.trim().length === 0) {
			throw new Error("Environment diagnostics require a project root.");
		}
		const unused_violations = request.timer.measure("unused-files", () => this.unused_python(request));
		const markdown_violations = request.timer.measure("markdown-analysis", () =>
			this._text_files
				.for_project(request.environment_root, request.inventory.ignored_directories)
				.violations_for_files(request.inventory.markdown_files, request.source_texts),
		);
		return [...unused_violations, ...markdown_violations];
	}
}
