import { TEST_PATH_SUFFIXES } from "src/constants";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { PythonCompositionImports } from "src/linting/composition_analysis/python_composition_imports";
import { RULE_IDS } from "src/linting/constants";
import { PythonClassOwnership } from "src/linting/orchestration/runtime/python/class-ownership/python_class_ownership";
import { PythonCollaboratorScanner } from "src/linting/orchestration/runtime/python/python_collaborator_scanner";
import { PythonScannerFileAnalysis } from "src/linting/orchestration/runtime/python/python_scanner_file_analysis";
import type {
	PythonScannerFileAnalysisOptions,
	PythonScannerOptions,
} from "src/linting/orchestration/runtime/python/python_scanner_file_types";
import type { PythonLintInput } from "src/model_types";
import type { PythonProjectNames } from "src/model_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintStageTimerContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import type {
	ProjectSourcePythonContract,
	PythonImportFileIndexContract,
	PythonImportSessionContract,
} from "src/source_protocols";
import { TestPathSyntax } from "src/test_path_syntax";

/** Responsibilities: _Python rule registration_, _project symbol resolution_. **/
export class PythonScanner {
	private readonly _source_imports: ProjectSourcePythonContract;
	private readonly _import_session: PythonImportSessionContract;
	private readonly _import_index: PythonImportFileIndexContract;
	private readonly _source_texts: ReadonlyMap<string, string>;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _collaborator_scanner: PythonCollaboratorScanner;
	private readonly _file_analysis: PythonScannerFileAnalysis;

	/** Responsibilities: _Python scanner initialization_. **/
	public constructor(options: PythonScannerOptions) {
		const { root, sources, stage_timer, syntax, class_declarations_index, import_index } = options;
		this._import_index = import_index;
		this._source_imports = new ProjectSourcePython(root, import_index);
		const project_files = new Set(sources.map((source) => source.absolute_path));
		this._import_session = this._source_imports.for_files(project_files);
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		const source_asts = new Map(
			sources
				.filter((source) => source.language === "python")
				.map((source) => [source.absolute_path, source.normalized_ast] as const),
		);
		this._source_texts = new Map(
			sources
				.filter((source) => source.language === "python")
				.map((source) => [source.absolute_path, source.text] as const),
		);
		const import_resolver = new PythonCompositionImports(
			{ root, files: new Set(sources.map((source) => source.absolute_path)), resolver: this._source_imports },
			source_asts,
		);
		this._collaborator_scanner = new PythonCollaboratorScanner({
			source_asts,
			import_resolver,
			test_path_syntax: this._test_path_syntax,
		});
		stage_timer.measure("rule.concrete-collaborator-created-per-operation.python.prepare", () =>
			this._collaborator_scanner.prepare(),
		);
		const class_ownership = new PythonClassOwnership(
			{ export_symbols: import_resolver, project_imports: this._source_imports, sources },
			class_declarations_index,
		);
		const file_analysis_options: PythonScannerFileAnalysisOptions = {
			path_adapter: options.path_adapter,
			class_ownership,
			source_asts,
			source_texts: this._source_texts,
			import_resolver,
			test_path_syntax: this._test_path_syntax,
			import_session: this._import_session,
			import_index: this._import_index,
			syntax,
		};
		this._file_analysis = new PythonScannerFileAnalysis(file_analysis_options);
	}

	/** Responsibilities: _Python project name extraction_. **/
	public project_names(input: PythonLintInput): PythonProjectNames {
		return {
			project_class_names: input.python_class_names,
			project_protocol_names: input.project_protocol_names,
			project_type_names: input.project_type_names,
			project_alias_names: input.project_alias_names,
		};
	}

	/** Responsibilities: _lint Python file output_. **/
	public lint_python_file(input: PythonLintInput, stage_timer: LintStageTimerContract): ViolationContract[] {
		const names = this.project_names(input);
		const violations = this._file_analysis.file_rule_violations({ input, stage_timer }, names);
		const constructor_findings = stage_timer.measure(
			`rule.${RULE_IDS.hidden_constructor_dependency}.python`,
			() => this._file_analysis.project_constructor_violations(input),
		);
		const collaborator_violations = stage_timer.measure(
			"rule.concrete-collaborator-created-per-operation.python-project",
			() => this._collaborator_scanner.violations(input),
		);
		return [...violations, ...constructor_findings, ...collaborator_violations];
	}
}
