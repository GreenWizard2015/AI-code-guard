import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { EMPTY_PROJECT_NAMES, TYPE_SCRIPT_READY_RULE_KINDS } from "src/core/project-context/constants";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { ReadyRuleActivation, ReadyRuleApplication, ReadyRuleContextInput } from "src/core/project-context/types";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import { TypeScriptModuleExportsContext } from "src/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptNamingRules } from "src/type_script_naming_rules";
import { TypeScriptValueNodeVerifier } from "src/type_script_value_node_verifier";
import type { RuleContextContract } from "src/types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _ready rule prepass_, _precomputed diagnostics_. **/
export class TypeScriptReadyRulePrepass {
	private readonly _repo_root: string;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _stage_timer: LintStageTimerContract;
	private readonly _value_rule: ASTSourceRuleContract;
	private readonly _naming_rule: ASTSourceRuleContract;

	/** Responsibilities: _source rule context_. **/
	private context(options: ReadyRuleContextInput): RuleContextContract {
		const { source, results } = options;
		const exports_context = new TypeScriptModuleExportsContext(
			this._repo_root,
			source.source_resolver,
			false,
			this._source_io,
		);
		const source_record = { ...source, precomputed_rule_results: results };
		const runtime = new TypeScriptSourceRuleRuntime(
			source_record,
			EMPTY_PROJECT_NAMES,
			exports_context.module_exports(),
			[source_record],
		);
		return runtime.context_for_source([], source.normalized_ast, this._stage_timer);
	}

	/** Responsibilities: _ready-rule dispatch_. **/
	private apply_ready_rules(application: ReadyRuleApplication): void {
		const { source, context, activation } = application;
		const root = source.typescript_ast.source_file_node();
		source.traversal.dispatch_registered_nodes(
			root,
			({ node }) => {
				const request: TypeScriptNodeVerificationRequest = { node, context };
				if (activation.value && TYPE_SCRIPT_READY_RULE_KINDS.value.has(node.kind)) {
					this._value_rule.verify(request);
				}
				if (activation.naming && TYPE_SCRIPT_READY_RULE_KINDS.naming.has(node.kind)) {
					this._naming_rule.verify(request);
				}
			},
			TYPE_SCRIPT_READY_RULE_KINDS.registered,
		);
	}

	/** Responsibilities: _ready-rule diagnostics_, _source preparation_. **/
	private capture_source_results(source: LintSourceRecordData, activation: ReadyRuleActivation): LintSourceRecordData {
		const capture = new TypeScriptPrecomputedRuleResults(TypeScriptPrecomputedRuleResultsMode.Capture, new Map());
		const context = this.context({ source, results: capture });
		this.apply_ready_rules({ source, context, activation });
		const results = capture.replay_cache();
		return { ...source, precomputed_rule_results: results };
	}

	/** Responsibilities: _rule prepass dependencies_. **/
	public constructor(repo_root: string, source_io: ProjectSourceIOContract, stage_timer: LintStageTimerContract) {
		this._repo_root = repo_root;
		this._source_io = source_io;
		this._stage_timer = stage_timer;
		this._value_rule = new TypeScriptValueNodeVerifier(new TypeScriptObjectAliasDeclarationIndex());
		this._naming_rule = new TypeScriptNamingRules();
	}

	/** Responsibilities: _source rule precomputation_. **/
	public prepare_source(source: LintSourceRecordData): LintSourceRecordData {
		const is_typescript = source.language === TYPESCRIPT_LANGUAGE;
		const already_prepared = source.precomputed_rule_results.precomputed();
		if (!is_typescript || already_prepared) {
			return source;
		}
		const activation: ReadyRuleActivation = {
			value: this._value_rule.active_for(source.text),
			naming: this._naming_rule.active_for(source.text),
		};
		if (!activation.value && !activation.naming) {
			return source;
		}
		return this.capture_source_results(source, activation);
	}

	/** Responsibilities: _record rule precomputation_. **/
	public prepare(records: readonly LintSourceRecordData[]): LintSourceRecordData[] {
		return records.map((source) => this.prepare_source(source));
	}
}
