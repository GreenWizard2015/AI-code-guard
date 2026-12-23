import type { FileAnalysisCacheContract } from "src/cache_protocols";
import type { FileLintRunOptions } from "src/core/lint-analysis/types";
import type { IOContract } from "src/io/protocols";
import type { PythonProjectNames } from "src/model_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { CodeCategoryIndexContract } from "src/rules/support/protocols";
import type {
	CodingRuleLinterContract,
	FileViolationCollectorContract,
	LintProjectContextContract,
	LintStageTimerContract,
} from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TestFileViolationCollectorContract } from "src/testing_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptSourceFileAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";

export type CachedFileOptions = {
	file: string;
	source: LintSourceRecordData;
	ignored: boolean;
	stage_timer: LintStageTimerContract;
	cache: FileAnalysisCacheContract;
};

export type FileAnalysisOptions = {
	source: LintSourceRecordData;
	ignored: boolean;
	stage_timer: LintStageTimerContract;
	names: PythonProjectNames;
	repo_root: string;
	coding_rule_linter: CodingRuleLinterContract;
	violation_collector: FileViolationCollectorContract;
};

export type FileLintOptions = {
	file: string;
	repo_root: string;
	stage_timer: LintStageTimerContract;
	names: PythonProjectNames;
	context: LintProjectContextContract;
	ignored_files: ReadonlySet<string>;
	cache: FileAnalysisCacheContract;
	coding_rule_linter: CodingRuleLinterContract;
	violation_collector: FileViolationCollectorContract;
};

/** Responsibilities: _file violation collector dependencies_. **/
export type FileViolationCollectorDependencies = {
	tests: TestFileViolationCollectorContract;
	file_io: IOContract;
	source_io: ProjectSourceIOContract;
	entry_point_files: ReadonlySet<string>;
	code_categories: CodeCategoryIndexContract;
	path_adapter: NodePathAdapterProtocol;
	source_files: TypeScriptSourceFileAdapterProtocol;
	typescript_ast_adapters: TypeScriptAstAdapterDependencies;
};

/** Responsibilities: _FileLintExecution_, _FileLinterWorkerContract_. **/
export type FileLintExecution = { options: FileLintRunOptions; cache: FileAnalysisCacheContract };

/** Responsibilities: _worker file linting contract_. **/
export interface FileLinterWorkerContract {
	lint_file(file: string, execution: FileLintExecution): ViolationContract[];
}
