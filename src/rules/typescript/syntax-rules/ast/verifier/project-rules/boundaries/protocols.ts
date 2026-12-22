import type { RuleContextContract } from "src/linting/types";
import type { ProjectNames } from "src/project_analysis_types";
import type { AstCallableNode, AstClassField } from "src/types";
import type { ProjectBoundaryNameSets } from "src/typescript_analysis_types";

/** Responsibilities: _project boundary name lookup_. **/
export interface TypeScriptProjectBoundaryNameSetsContract {
	names(project_names: ProjectNames): ProjectBoundaryNameSets;
}

/** Responsibilities: _project boundary violation reporting_. **/
export interface TypeScriptProjectBoundaryReporterContract {
	append(
		boundary_context: RuleContextContract,
		callables: readonly AstCallableNode[],
		fields: readonly AstClassField[],
	): void;
}
