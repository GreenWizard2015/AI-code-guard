import type { DirectoryFacadeRulesContract, DirectorySourceStructureContract } from "src/analysis_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { IOContract } from "src/io/protocols";
import type { DirectoryFileSet } from "src/project_analysis_types";
import type { ModuleDeclarationsRuleContract } from "src/shared_services_protocols";
import type { AstClassNode, NormalizedAstFile } from "src/types";
import type { ViolationContract } from "src/reporting_protocols";

/** Responsibilities: _directory violation collection_, _source structure analysis_. **/
export interface DirectoryStructureRulesContract {
	append_directory_violations(
		violations: ViolationContract[],
		files: string[],
		repo_root: string,
		class_counts: ReadonlyMap<string, readonly AstClassNode[]>,
		source_asts: ReadonlyMap<string, NormalizedAstFile>,
	): void;
}

export type DirectoryStructureRulesOptions = {
	directory_files: DirectoryFileSet;
	file_io: IOContract;
	module_declarations_rule: ModuleDeclarationsRuleContract;
	facade_rules: DirectoryFacadeRulesContract;
	source_structure: DirectorySourceStructureContract;
	path_adapter: NodePathAdapterProtocol;
};
