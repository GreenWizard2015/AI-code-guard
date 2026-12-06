import type { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import type { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _direct language rule case_. **/
export type DirectCase = {
	readonly rule_id: string;
	readonly typescript: string;
	readonly python: string;
};

export type CallableRulePair = (
	typescript_violations: readonly ViolationContract[],
	python_violations: readonly ViolationContract[],
	rule_id: string,
) => boolean[];

export type DirectSource = {
	ast_file: TypeScriptAstFile;
	source_ast: SourceFileAst;
};

/** Responsibilities: _project language rule case_. **/
export type ProjectCase = {
	readonly rule_id: string;
	readonly typescript: ReadonlyMap<string, string>;
	readonly python: ReadonlyMap<string, string>;
};

/** Responsibilities: _language parity case execution_. **/
export interface LanguageParityCaseRunnerContract {
	direct_results(cases: readonly DirectCase[]): boolean[][];
	architecture_results(cases: readonly DirectCase[]): boolean[][];
	project_results(cases: readonly ProjectCase[]): boolean[][];
}
