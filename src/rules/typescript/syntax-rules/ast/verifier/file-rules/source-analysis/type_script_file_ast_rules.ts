import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { RuleParameters } from "src/rule_parameters";
import type {
	TypeScriptFileAstRulesOptions,
	TypeScriptFileDeclarationRulesContract,
	TypeScriptFileRuleDispatchRequest,
	TypeScriptFileSemanticRulesContract,
	TypeScriptFileTextRulesContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { TypeScriptProjectFileRules } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_file_rules";
import type { TypeScriptProjectFileRulesContract } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { RuleParameterName } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _source file analysis_, _project file analysis_. **/
export class TypeScriptFileAstRules implements ASTSourceRuleContract {
	private readonly _text_rules: TypeScriptFileTextRulesContract;
	private readonly _declaration_rules: TypeScriptFileDeclarationRulesContract;
	private readonly _semantic_rules: TypeScriptFileSemanticRulesContract;
	private readonly _project_rules: TypeScriptProjectFileRulesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _duplicate type shape reporting_. **/
	private append_type_shapes(
		file: string,
		source_file: ts.SourceFile,
		stage_timer: LintStageTimerContract,
		context: RuleContextContract,
	): void {
		stage_timer.measure(`rule.${RULE_IDS.duplicate_type_shape}.typescript`, () => {
			const shape_analyzer = new DuplicateTypeShapes(this._typescript);
			const duplicates = shape_analyzer.duplicate_typescript_shapes({
				source_file,
				shape_nodes: context.state().analysis.traversal.declaration_lists().shape_nodes,
			});
			const rule = new DiagnosticRule(RULE_IDS.duplicate_type_shape);
			for (const duplicate of duplicates) {
				context.append_violation(
					rule.parameterized_violation(
						file,
						duplicate.line,
						new RuleParameters(
							new Map<RuleParameterName, string>([[RuleParameterName.Names, duplicate.names.join(", ")]]),
						),
					),
				);
			}
		});
	}

	/** Responsibilities: _file rule orchestration_. **/
	private append_file_rules(dispatch: TypeScriptFileRuleDispatchRequest): void {
		const request = dispatch.verification;
		this._text_rules.append(request);
		const source_state = request.context.state().source;
		this._declaration_rules.append_class_filename(request);
		this._declaration_rules.append_module_declarations({
			file: source_state.file,
			normalized_ast: source_state.normalized_ast,
			context: request.context,
		});
		this._semantic_rules.append(request);
		const rule_scope = request.context.state().project.rule_scope;
		if (!rule_scope.project_scope()) {
			return;
		}
		const project_dispatch = { verification: request, analysis: rule_scope.project_analysis() };
		this._project_rules.append_test_rules(project_dispatch);
		this._project_rules.append_directory_rules(project_dispatch);
	}

	/** Responsibilities: _file rule initialization_. **/
	public constructor(options: TypeScriptFileAstRulesOptions) {
		const { text_rules, declaration_rules, semantic_rules, path_adapter, ast_adapters } = options;
		this._typescript = ast_adapters.typescript;
		this._text_rules = text_rules;
		this._declaration_rules = declaration_rules;
		this._semantic_rules = semantic_rules;
		this._project_rules = new TypeScriptProjectFileRules(
			options.project_rule_cache,
			options.source_map_cache,
			path_adapter,
			ast_adapters,
		);
	}

	/** Responsibilities: _file rule activation_. **/
	public active_for(): boolean {
		return true;
	}

	/** Responsibilities: _file rule dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.syntax.source_file(request.node).visit(
			() => {
				this.append_file_rules({ verification: request });
				const {
					source: { file, source_file },
					analysis: { stage_timer },
				} = request.context.state();
				this.append_type_shapes(file, source_file, stage_timer, request.context);
			},
			() => {
				// Non-source-file nodes do not have file-level rules to dispatch.
			},
		);
	}
}
