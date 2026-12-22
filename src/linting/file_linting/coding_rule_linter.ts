import { PythonCodingRuleSourceAnalysis } from "src/linting/orchestration/runtime/python/coding_rules/python_coding_rule_source_analysis";
import { TypeScriptCodingRules } from "src/linting/orchestration/runtime/typescript/type_script_coding_rules";
import { TestPathSyntax } from "src/test_path_syntax";
import { TestPathKind } from "src/types";

import {
	RESPONSIBILITY_ACTION_EXTENSIONS,
	RESPONSIBILITY_ACTION_WORDS,
	RESPONSIBILITY_CONDITION_WORDS,
	RESPONSIBILITY_NOUN_WORDS,
	TEST_PATH_SUFFIXES,
} from "src/constants";
import { CodingRuleSourceServicesCache } from "src/linting/orchestration/runtime/file_linting/coding_rule_source_services_cache";
import { RecoveredSourceRuleAnalyzer } from "src/linting/file_linting/recovered_source_rule_analyzer";
import { RecoveredSourceRuleContext } from "src/linting/file_linting/recovered_source_rule_context";
import { TypeScriptRuleContext } from "src/linting/type_script_rule_context";
import type {
	CodingRuleLinterCreationOptions,
	TypeScriptCodingRulesOptions,
} from "src/linting/types";
import type { CodingRuleSourceServices } from "src/linting/coding_rule_source_services_types";
import type { DuplicateTypeShapesContract } from "src/analysis_protocols";
import type { RuleContextContract, TypeScriptRuleScopeContract } from "src/linting/types";
import type { ProjectNames } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import { ResponsibilityRules } from "src/rules/architecture/responsibility_rules";
import { ResponsibilityWording } from "src/rules/architecture/responsibility_wording";
import type {
	CodingRuleLinterContract,
	LintStageTimerContract,
	SyntaxContract,
	TestPathSyntaxContract,
} from "src/shared_services_protocols";
import type { SourceFileAstContract } from "src/source_protocols";
import type { CodingRuleSourceData } from "src/source_types";
import type ts from "typescript";

/** Responsibilities: _coding rule collection_, _responsibility violation collection_. **/
export class CodingRuleLinter implements CodingRuleLinterContract {
	private readonly _duplicate_type_shapes: DuplicateTypeShapesContract;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _syntax: SyntaxContract;
	private readonly _responsibility_rules: ResponsibilityRules;
	private readonly _typescript_coding_rules: TypeScriptCodingRules;
	private readonly _source_services_cache: CodingRuleSourceServicesCache;
	private readonly _project_names: ProjectNames;
	private readonly _rule_scope: TypeScriptRuleScopeContract;
	private readonly _apply_source_filters: boolean;

	/** Responsibilities: _TypeScript rules_. **/
	private append_typescript_rules(
		violations: ViolationContract[],
		source: CodingRuleSourceData,
		source_file: ts.SourceFile,
		ast_timer: LintStageTimerContract,
	): void {
		const services = this._source_services_cache.for_resolver(source.source_resolver);
		const node_rules = ast_timer.measure("typescript.ast-rule.registry-build", () => {
			if (this._apply_source_filters) {
				return services.node_rules.build(source.text);
			}
			return services.node_rules.unfiltered_verifier();
		});
		const context = this.source_context(violations, source, source_file, ast_timer, services);
		const verifier_request = { source_root: source_file, context, stage_timer: ast_timer };
		ast_timer.measure("file-analysis.typescript.post-remaining.coding-rules.ast-rules", () =>
			node_rules.verify_source_file(verifier_request),
		);
		if (this._syntax.syntax_issues(source_file).length > 0) {
			this._typescript_coding_rules.append_recovered_rules(violations, source.file, source.text, ast_timer);
		}
	}

	/** Responsibilities: _TypeScript source rule context_. **/
	private source_context(
		violations: ViolationContract[],
		source: CodingRuleSourceData,
		source_file: ts.SourceFile,
		ast_timer: LintStageTimerContract,
		services: CodingRuleSourceServices,
	): RuleContextContract {
		const context_options = {
			stage_timer: ast_timer,
			normalized_ast: source.normalized_ast,
			project_names: this._project_names,
			rule_scope: this._rule_scope,
			source_resolver: source.source_resolver,
			module_exports: services.module_exports,
			source_index: services.source_index,
			traversal: source.traversal,
			precomputed_rule_results: source.precomputed_rule_results,
		};
		return new TypeScriptRuleContext(violations, source.file, source_file, context_options);
	}

	/** Responsibilities: _Python rule collector initialization_. **/
	public constructor(options: CodingRuleLinterCreationOptions) {
		const filesystem_fallback = options.options.filesystem_fallback;
		const apply_source_filters = options.options.apply_source_filters;
		this._syntax = options.syntax;
		this._responsibility_rules = new ResponsibilityRules(
			new ResponsibilityWording(
				new Set([...RESPONSIBILITY_ACTION_WORDS, ...RESPONSIBILITY_ACTION_EXTENSIONS]),
				RESPONSIBILITY_CONDITION_WORDS,
				RESPONSIBILITY_NOUN_WORDS,
			),
		);
		this._project_names = options.project_names;
		this._rule_scope = options.rule_scope;
		this._apply_source_filters = apply_source_filters;
		const recovered_source_analyzer = new RecoveredSourceRuleAnalyzer({
			registry_constructor: options.options.registry_constructor,
			typescript_ast_adapters: options.options.typescript_ast_adapters,
			path_adapter: options.options.path_adapter,
			apply_source_filters,
			context: new RecoveredSourceRuleContext(
				options.project_names,
				options.map_cache,
				options.options.path_adapter,
				options.options.typescript_ast_adapters,
			),
		});
		const typescript_options: TypeScriptCodingRulesOptions = {
			syntax: this._syntax,
			ast_options_factory: options.ast_options_factory,
			recovered_source_analyzer,
		};
		this._typescript_coding_rules = new TypeScriptCodingRules(typescript_options);
		this._duplicate_type_shapes = options.duplicate_type_shapes;
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		this._source_services_cache = new CodingRuleSourceServicesCache(
			{
				project_root: options.project_root,
				filesystem_fallback,
				source_io: options.source_io,
				property_bindings: options.property_bindings,
				registry_constructor: options.options.registry_constructor,
				typescript_ast_adapters: options.options.typescript_ast_adapters,
				path_adapter: options.options.path_adapter,
			},
		);
	}

	/** Responsibilities: _Python source rule violations_. **/
	public lint_python(
		source_ast: SourceFileAstContract,
		python_postprocess_timer: LintStageTimerContract,
	): ViolationContract[] {
		const prepared_source = source_ast.snapshot();
		const responsibilities = this._responsibility_rules.collect(
			prepared_source.file,
			prepared_source.normalized_ast.module_declarations.responsibility_targets,
		);
		const analysis = new PythonCodingRuleSourceAnalysis(
			prepared_source,
			this._duplicate_type_shapes,
			this._test_path_syntax,
			python_postprocess_timer,
		);
		const is_test_file = this._test_path_syntax.classify(prepared_source.file).has(TestPathKind.TestFile);
		return [...responsibilities, ...analysis.python_issues(is_test_file)];
	}

	/** Responsibilities: _TypeScript source rule violations_. **/
	public lint_typescript(
		source_ast: SourceFileAstContract,
		typescript_rule_timer: LintStageTimerContract,
	): ViolationContract[] {
		const prepared_source = source_ast.snapshot();
		if (prepared_source.file.endsWith(".py")) {
			return this._responsibility_rules.collect(
				prepared_source.file,
				prepared_source.normalized_ast.module_declarations.responsibility_targets,
			);
		}
		const violations: ViolationContract[] = [];
		this.append_typescript_rules(violations, prepared_source, prepared_source.source_file, typescript_rule_timer);
		violations.sort((left, right) => left.line() - right.line());
		return violations;
	}
}
