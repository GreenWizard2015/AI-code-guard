import type { PythonCompositionImportsContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { PythonLintInput } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintFileNameContract } from "src/project_protocols";
import type { PythonClassDeclarationsIndexContract, PythonClassOwnershipStateContract } from "src/python_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { SyntaxContract, TestPathSyntaxContract } from "src/shared_services_protocols";
import type { PythonImportFileIndexContract, PythonImportSessionContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { NormalizedAstFile } from "src/types";

/** Responsibilities: _Python lint file data_, _project class lookup input_. **/
export type PythonLintAnalysisInput = {
	readonly file_name: LintFileNameContract;
	readonly source_file: string;
	readonly normalized_ast: NormalizedAstFile;
	readonly python_class_names: ReadonlySet<string>;
};

/** Responsibilities: _Python scanner file analysis request_. **/
export type PythonScannerFileAnalysisRequest = {
	readonly input: PythonLintInput;
	readonly stage_timer: LintStageTimerContract;
};

/** Responsibilities: _Python file analysis dependencies_. **/
export type PythonScannerFileAnalysisOptions = {
	readonly path_adapter: NodePathAdapterProtocol;
	readonly class_ownership: PythonClassOwnershipStateContract;
	readonly source_asts: ReadonlyMap<string, NormalizedAstFile>;
	readonly source_texts: ReadonlyMap<string, string>;
	readonly import_resolver: PythonCompositionImportsContract;
	readonly test_path_syntax: TestPathSyntaxContract;
	readonly import_session: PythonImportSessionContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly syntax: SyntaxContract;
};

/** Responsibilities: _Python project scanner dependencies_. **/
export type PythonScannerOptions = {
	readonly path_adapter: NodePathAdapterProtocol;
	readonly root: string;
	readonly sources: readonly LintSourceRecordData[];
	readonly stage_timer: LintStageTimerContract;
	readonly syntax: SyntaxContract;
	readonly class_declarations_index: PythonClassDeclarationsIndexContract;
	readonly import_index: PythonImportFileIndexContract;
};

/** Responsibilities: _project finding context_. **/
export type PythonProjectFindingContext = {
	readonly input: PythonLintAnalysisInput;
	readonly rule: DiagnosticRuleContract;
	readonly violations: ViolationContract[];
};
