import type { NormalizedAstFile } from "src/types";
import type { PythonLintInput } from "src/model_types";
import type { LintStageTimerContract, SyntaxContract } from "src/shared_services_protocols";
import type { PythonImportFileIndexContract, PythonImportSessionContract } from "src/source_protocols";
import type { PythonRuleInput } from "src/linting/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";

export type PythonArchitectureRuleCollectorOptions = {
	readonly input: PythonRuleInput;
	readonly stage_timer: LintStageTimerContract;
	readonly project_sources: ReadonlyMap<string, NormalizedAstFile>;
	readonly project_source_texts: ReadonlyMap<string, string>;
	readonly import_session: PythonImportSessionContract;
	readonly syntax: SyntaxContract;
};

export type PythonAstFileRuleCollectorRequest = {
	readonly input: PythonLintInput;
	readonly ast: NormalizedAstFile;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly production_import_names: ReadonlySet<string>;
	readonly stage_timer: LintStageTimerContract;
	readonly project_sources: ReadonlyMap<string, NormalizedAstFile>;
	readonly project_source_texts: ReadonlyMap<string, string>;
	readonly import_session: PythonImportSessionContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly syntax: SyntaxContract;
};

export type PythonAstFileRuleAssemblyRequest = {
	readonly input: PythonLintInput;
	readonly ast: NormalizedAstFile;
	readonly path_adapter: NodePathAdapterProtocol;
	readonly production_import_names: ReadonlySet<string>;
	readonly stage_timer: LintStageTimerContract;
	readonly import_index: PythonImportFileIndexContract;
	readonly syntax: SyntaxContract;
};
