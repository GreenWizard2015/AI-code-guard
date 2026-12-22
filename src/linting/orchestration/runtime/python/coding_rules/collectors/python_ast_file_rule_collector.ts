import { PythonArchitectureRuleCollector } from "src/linting/orchestration/runtime/python/coding_rules/collectors/python_architecture_rule_collector";
import { PythonAstFileRuleAssembly } from "src/linting/orchestration/runtime/python/coding_rules/collectors/python_ast_file_rule_assembly";
import { PythonMetricRuleCollector } from "src/linting/orchestration/runtime/python/coding_rules/collectors/python_metric_rule_collector";
import type { PythonAstFileRuleCollectorRequest } from "src/linting/orchestration/runtime/python/coding_rules/collectors/types";
import type { PythonRuleInput } from "src/linting/types";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";

/** Responsibilities: _Python diagnostic input preparation_, _Python rule diagnostics collection_. **/
export class PythonAstFileRuleCollector {
	private readonly _request: PythonAstFileRuleCollectorRequest;

	/** Responsibilities: _metric type rules_. **/
	private append_metrics(input: PythonRuleInput, stage_timer: LintStageTimerContract): void {
		const metric_rules = new PythonMetricRuleCollector(input, stage_timer);
		metric_rules.append_metrics();
		metric_rules.append_type_rules();
	}

	/** Responsibilities: _architecture and syntax rules_. **/
	private append_architecture(input: PythonRuleInput, request: PythonAstFileRuleCollectorRequest): void {
		const architecture_rules = new PythonArchitectureRuleCollector({
			input,
			stage_timer: request.stage_timer,
			project_sources: request.project_sources,
			project_source_texts: request.project_source_texts,
			import_session: request.import_session,
			syntax: request.syntax,
		});
		architecture_rules.append_architecture_rules();
		architecture_rules.append_syntax_rules();
	}

	/** Responsibilities: _Python file diagnostic input_. **/
	public constructor(request: PythonAstFileRuleCollectorRequest) {
		this._request = request;
	}

	/** Responsibilities: _Python rule input assembly_. **/
	public prepare_input(): PythonRuleInput {
		const request = this._request;
		const assembly = new PythonAstFileRuleAssembly({
			input: request.input,
			ast: request.ast,
			path_adapter: request.path_adapter,
			production_import_names: request.production_import_names,
			stage_timer: request.stage_timer,
			import_index: request.import_index,
			syntax: request.syntax,
		});
		return assembly.prepare_input();
	}

	/** Responsibilities: _Python file violation collection_. **/
	public collect_violations(): ViolationContract[] {
		const request = this._request;
		const input = this.prepare_input();
		this.append_metrics(input, request.stage_timer);
		this.append_architecture(input, request);
		return input.violations;
	}
}
