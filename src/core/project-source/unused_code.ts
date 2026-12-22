import { PYTHON_SOURCE_EXTENSION, TEST_PATH_SUFFIXES } from "src/constants";
import { ProjectSourceScanner } from "src/core/project-source/project_source_scanner";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { PythonImportFileIndexContract } from "src/source_protocols";
import type { WorkerUrlPathsContract } from "src/core/project-source/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { UnusedSourceOptions } from "src/model_types";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { ProjectSourceScanContract } from "src/source_protocols";
import type { UnusedCodeContract } from "src/source_protocols";
import { TestPathSyntax } from "src/test_path_syntax";
import { TestPathKind } from "src/types";
import { RuleParameterName } from "src/types";
import { RuleParameters } from "src/rule_parameters";

/** Responsibilities: _unresolved import detection_, _unused file analysis_. **/
export class UnusedCode implements UnusedCodeContract {
	private readonly _missing_import_rule: RuleContract;
	private readonly _unused_file_rule: RuleContract;
	private readonly _python_import_index: PythonImportFileIndexContract;
	private readonly _worker_url_paths: WorkerUrlPathsContract;

	/** Responsibilities: _missing import diagnostics_. **/
	private unresolved_import_violations(
		scanner: ProjectSourceScanContract,
		files: string[],
	): ViolationContract[] {
		const available = new Set(files);
		return files.flatMap((importer) => {
			const file = scanner.project_source_entry().project_path(importer).relative;
			const specifiers = scanner.imports(importer, available).unresolved_specifiers();
			return specifiers.map((specifier) =>
				this._missing_import_rule.parameterized_violation(
					file,
					0,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Specifier, specifier]])),
				),
			);
		});
	}

	/** Responsibilities: _diagnostic policy_. **/
	public constructor(
		import_index: PythonImportFileIndexContract,
		worker_url_paths: WorkerUrlPathsContract,
	) {
		this._python_import_index = import_index;
		this._worker_url_paths = worker_url_paths;
		this._missing_import_rule = new DiagnosticRule("missing-import");
		this._unused_file_rule = new DiagnosticRule("unused-file");
	}
	/** Responsibilities: _public operation_. **/
	public collect_scanner_violations(
		root: string,
		scanner: ProjectSourceScanContract,
		files: string[],
	): ViolationContract[] {
		void root;
		const unresolved = this.unresolved_import_violations(scanner, files);
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		const reachable = scanner.reachable_files(files);
		const source_entry = scanner.project_source_entry();
		const unused = files.flatMap((file) => {
			const path = source_entry.project_path(file).relative;
			if (syntax.classify(path).has(TestPathKind.TestFile) || reachable.has(file)) {
				return [];
			}
			return [this._unused_file_rule.violation(path, 0)];
		});
		return [...unresolved, ...unused];
	}

	/** Responsibilities: _reporting unused scanning projection_. **/
	public collect_unused_files(options: UnusedSourceOptions): ViolationContract[] {
		const { root, source } = options;
		const scanner = new ProjectSourceScanner(
			root,
			source,
			new SourceFileMapCache(),
			this._python_import_index,
			this._worker_url_paths,
		);
		const files = scanner.files();
		return this.collect_scanner_violations(root, scanner, files);
	}

	/** Responsibilities: _Python global unused-file diagnostics_. **/
	public unused_python_violations(options: UnusedSourceOptions): ViolationContract[] {
		const { root, source } = options;
		const scanner = new ProjectSourceScanner(
			root,
			source,
			new SourceFileMapCache(),
			this._python_import_index,
			this._worker_url_paths,
		);
		const files = scanner.files().filter((file) => file.endsWith(PYTHON_SOURCE_EXTENSION));
		return this.collect_scanner_violations(root, scanner, files);
	}
}
