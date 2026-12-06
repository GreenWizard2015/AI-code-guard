import type { RecoveredRuleContextInput } from "src/contracts/protocols/lint_runtime_protocols";
import { RecoveredSourceRuleAnalyzer } from "src/linting/orchestration/runtime/typescript/recovered_source_rule_analyzer";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { ViolationValue } from "src/model/violation_value";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ProjectNames } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import type { SyntaxContract } from "src/shared_services_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _recovered source preparation_, _AST rule verification_, _diagnostic line mapping_. **/
export class TypeScriptCodingRules {
	private readonly _syntax: SyntaxContract;
	private readonly _recovered_source_analyzer: RecoveredSourceRuleAnalyzer;
	private readonly recovered_prefix = "function recovered() { ";
	private readonly recovered_suffix = " }";
	private readonly recovered_catch_keyword = "catch";
	private readonly recovered_catch = "try {} catch {}";

	/** Responsibilities: _recovered violation line assignment_. **/
	private recovered_line_violation(violation: ViolationContract, line: number): ViolationContract {
		return new ViolationValue({
			file: violation.file(),
			line,
			message: violation.message(),
			hint: violation.hint(),
			rule_id: violation.rule_id(),
			priority: violation.priority(),
		});
	}

	/** Responsibilities: _recovered source violation insertion_. **/
	private append_source_violations(
		collected: ViolationContract[],
		found: readonly ViolationContract[],
		line: number,
	): void {
		for (const violation of found) {
			if (violation.rule_id() !== "parse-error") {
				collected.push(this.recovered_line_violation(violation, line));
			}
		}
	}

	/** Responsibilities: _recovered rule analysis configuration_. **/
	public constructor(syntax: SyntaxContract, project_names: ProjectNames) {
		this._syntax = syntax;
		this._recovered_source_analyzer = new RecoveredSourceRuleAnalyzer(project_names);
	}

	/** Responsibilities: _source line rule wrapping_. **/
	public recover_rule_source(source: string): string {
		const trimmed = source.trim();
		if (!trimmed) {
			return "";
		}
		if (trimmed.includes(this.recovered_catch_keyword)) {
			return this.recovered_catch;
		}
		return `${this.recovered_prefix}${trimmed}${this.recovered_suffix}`;
	}

	/** Responsibilities: _recovered rule violation collection_. **/
	public append_recovered_rules(
		violations: ViolationContract[],
		file: string,
		text: string,
		stage_timer: LintStageTimerContract,
	): void {
		for (const [line, source] of this._syntax.split_lines(text).entries()) {
			const recovered = this.recover_rule_source(source);
			if (recovered.length === 0) {
				continue;
			}
			const ast_file = new TypeScriptAstFile(file, recovered);
			const input: RecoveredRuleContextInput = {
				violations: [],
				file,
				ast_file,
				traversal: new TypeScriptAstTraversal(ast_file.source_file_node()),
				stage_timer,
			};
			stage_timer.measure("typescript.ast-rule.recovered-source", () => {
				const found = this._recovered_source_analyzer.analyze(input);
				this.append_source_violations(violations, found, line + 1);
			});
		}
	}
}
