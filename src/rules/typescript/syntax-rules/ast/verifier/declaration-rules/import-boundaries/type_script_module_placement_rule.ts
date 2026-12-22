import type { ASTSourceRuleContract, TypeScriptProjectAnalysisContract } from "src/ast_verifier_protocols";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import type { ViolationContract } from "src/reporting_protocols";
import { ModulePlacementAnalyzer } from "src/rules/architecture/module_placement_analyzer";
import type { ProjectRuleResultCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _project module placement_, _project violation reporting_. **/
export class TypeScriptModulePlacementRule implements ASTSourceRuleContract, TypeScriptProjectAnalysisContract {
	private readonly _results: ProjectRuleResultCacheContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source-file placement violations_. **/
	private violations_by_file(violations: readonly ViolationContract[]): Map<string, ViolationContract[]> {
		const by_file = new Map<string, ViolationContract[]>();
		for (const violation of violations) {
			const violations = by_file.get(violation.file()) ?? [];
			violations.push(violation);
			by_file.set(violation.file(), violations);
		}
		return by_file;
	}

	/** Responsibilities: _project placement rule setup_. **/
	public constructor(results: ProjectRuleResultCacheContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._results = results;
		this._typescript = typescript;
	}

	/** Responsibilities: _project placement reporting_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const is_source_file = this._typescript.syntax.source_file(request.node).visit(
			() => true,
			() => false,
		);
		if (!is_source_file) {
			return;
		}
		const rule_scope = request.context.state().project.rule_scope;
		if (!rule_scope.project_scope()) {
			return;
		}
		const scope = rule_scope.project_analysis();
		const grouped = this._results.grouped(scope, this.constructor.name, () =>
			this.violations_by_file(this.collect_project_violations(request)),
		);
		for (const violation of grouped.get(request.context.state().source.file) ?? []) {
			request.context.append_violation(violation);
		}
	}

	/** Responsibilities: _complete project placement analysis_. **/
	public collect_project_violations(request: TypeScriptNodeVerificationRequest): ViolationContract[] {
		const rule_scope = request.context.state().project.rule_scope;
		if (!rule_scope.project_scope()) {
			return [];
		}
		const analyzer = new ModulePlacementAnalyzer(rule_scope.project_analysis());
		const importers = analyzer.collect_importers();
		return analyzer.collect_language_violations(importers, TYPESCRIPT_LANGUAGE);
	}

	/** Responsibilities: _project placement activation_. **/
	public active_for(): boolean {
		return true;
	}
}
