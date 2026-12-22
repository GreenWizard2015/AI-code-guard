import { MAX_FILE_LINES, MIN_FILE_LINES, TYPESCRIPT_LANGUAGE } from "src/constants";
import { DirectoryCommentSegments } from "src/core/support/directory_comment_segments";
import { RULE_IDS } from "src/linting/constants";
import type { TypeScriptRuleScopeContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { RuleParameters } from "src/rule_parameters";
import { CodeCategoryIndex } from "src/rules/support/code_category_index";
import { NonEnglishSourceTextRules } from "src/rules/support/non_english_source_text_rules";
import { TypeScriptTestCallbackScanner } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/test-callbacks/type_script_test_callback_scanner";
import { TypeScriptFileTextScope } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_file_text_scope";
import { TypeScriptTestIntegrationUsage } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_test_integration_usage";
import type {
	IntegrationPlacementRequest,
	TestIntegrationUsageContract,
	TypeScriptFileTextRulesContract,
	TypeScriptFileTextScopeContract,
	TypeScriptTestIntegrationUsageOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NormalizedAstFile } from "src/types";
import { TestPathKind } from "src/types";
import { RuleParameterName } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _source text analysis_, _file path policy_. **/
export class TypeScriptFileTextRules implements TypeScriptFileTextRulesContract {
	private readonly _segments: DirectoryCommentSegments;
	private readonly _file_min: DiagnosticRuleContract;
	private readonly _file_max: DiagnosticRuleContract;
	private readonly _non_english: NonEnglishSourceTextRules;
	private readonly _file_text_scopes: WeakMap<TypeScriptRuleScopeContract, TypeScriptFileTextScopeContract>;
	private readonly _integration_rule: DiagnosticRuleContract;
	private readonly _missing_import_rule: DiagnosticRuleContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _project text scope selection_. **/
	private file_text_scope(scope: TypeScriptRuleScopeContract): TypeScriptFileTextScopeContract {
		const cached = this._file_text_scopes.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const services = new TypeScriptFileTextScope(scope, new CodeCategoryIndex(this._path_adapter));
		this._file_text_scopes.set(scope, services);
		return services;
	}

	/** Responsibilities: _maximum file size diagnostic_. **/
	private append_maximum_size(maximum_request: TypeScriptNodeVerificationRequest): void {
		const { source } = maximum_request.context.state();
		const file = source.file;
		const text = maximum_request.node.getFullText();
		const line_count = text.split("\n").length;
		if (line_count > MAX_FILE_LINES) {
			maximum_request.context.append_violation(
				this._file_max.parameterized_violation(
					file,
					1,
					new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, String(line_count)]])),
				),
			);
		}
	}

	/** Responsibilities: _minimum file size diagnostic_. **/
	private append_minimum_size(minimum_request: TypeScriptNodeVerificationRequest): void {
		const { source } = minimum_request.context.state();
		const file = source.file;
		const text = minimum_request.node.getFullText();
		const normalized_ast: NormalizedAstFile = source.normalized_ast;
		const scope = minimum_request.context.state().project.rule_scope;
		const code_lines = this._segments.count_code_lines(text, false, normalized_ast.module_declarations.docstring_spans);
		const categories = this.file_text_scope(scope).categories();
		if (categories.category_is_unique(file, normalized_ast, TYPESCRIPT_LANGUAGE, text)) {
			return;
		}
		if (code_lines < MIN_FILE_LINES) {
			minimum_request.context.append_violation(this._file_min.violation(file, 1));
		}
	}

	/** Responsibilities: _source language diagnostics_. **/
	private append_language(language_request: TypeScriptNodeVerificationRequest): void {
		const { source } = language_request.context.state();
		const violations = this._non_english.source_violations({
			file: source.file,
			text: language_request.node.getFullText(),
			language: TYPESCRIPT_LANGUAGE,
			test_file: source.test_file,
			docstring_spans: [],
		});
		for (const violation of violations) {
			language_request.context.append_violation(violation);
		}
	}

	/** Responsibilities: _E2E test import placement_. **/
	private append_import_placement(placement_query: IntegrationPlacementRequest): void {
		let imported_outside_tree = false;
		if (!placement_query.inside_tree) {
			imported_outside_tree = placement_query.usage.file_imported();
		}
		const misplaced_path = placement_query.misplaced_path;
		if (imported_outside_tree || misplaced_path) {
			placement_query.verification.context.append_violation(this._integration_rule.violation(placement_query.file, 1));
		}
	}

	/** Responsibilities: _missing E2E import diagnostics_. **/
	private append_missing_imports(missing_import_query: IntegrationPlacementRequest): void {
		const source = missing_import_query.verification.context.state().source;
		if (!source.path_kinds.has(TestPathKind.TestFileName) || !missing_import_query.inside_tree) {
			return;
		}
		for (const test_use of missing_import_query.usage.cases()) {
			if (!test_use.has_integration_import) {
				missing_import_query.verification.context.append_violation(
					this._missing_import_rule.violation(missing_import_query.file, test_use.line),
				);
			}
		}
	}

	/** Responsibilities: _test integration usage setup_. **/
	private integration_usage(placement_request: TypeScriptNodeVerificationRequest): TestIntegrationUsageContract {
		const { source } = placement_request.context.state();
		const scope = placement_request.context.state().project.rule_scope;
		const integration_context = this.file_text_scope(scope).integration_context();
		const callback_scanner = new TypeScriptTestCallbackScanner(source.source_file, this._ast_adapters.typescript);
		const callbacks = callback_scanner.callbacks();
		const options: TypeScriptTestIntegrationUsageOptions = {
			source_file: source.source_file,
			path_syntax: integration_context.path_syntax,
			source_path: source.file,
			project_sources: integration_context.sources,
			callbacks,
			ast_adapters: this._ast_adapters,
		};
		return new TypeScriptTestIntegrationUsage(options);
	}

	/** Responsibilities: _E2E test import placement_. **/
	private append_integration_placement(placement_request: TypeScriptNodeVerificationRequest): void {
		const { project, source } = placement_request.context.state();
		const file = source.file;
		const integration_scope = this.file_text_scope(project.rule_scope).integration_context().path_syntax;
		const inside_integration_tree = integration_scope.inside_integration_tree(file);
		const test_usage = this.integration_usage(placement_request);
		this.append_import_placement({
			verification: placement_request,
			file,
			inside_tree: inside_integration_tree,
			misplaced_path: integration_scope.integration_path_misplaced(file),
			usage: test_usage,
		});
		this.append_missing_imports({
			verification: placement_request,
			file,
			inside_tree: inside_integration_tree,
			misplaced_path: false,
			usage: test_usage,
		});
	}

	/** Responsibilities: _test file placement_, _integration import placement_. **/
	private append_test_path(path_request: TypeScriptNodeVerificationRequest): void {
		const { source } = path_request.context.state();
		const file = source.file;
		const root_test = source.path_kinds.has(TestPathKind.RootTestsFile);
		const test_file = source.path_kinds.has(TestPathKind.TestFile);
		if (test_file && !root_test) {
			const rule = new DiagnosticRule("test-file-location");
			path_request.context.append_violation(rule.violation(file, 1));
		}
		if (!root_test) {
			return;
		}
		this.append_integration_placement(path_request);
	}

	/** Responsibilities: _source text diagnostics_. **/
	private append_text_rules(text_request: TypeScriptNodeVerificationRequest): void {
		this.append_maximum_size(text_request);
		this.append_minimum_size(text_request);
		this.append_language(text_request);
	}

	/** Responsibilities: _file text policy_, _test path policy_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, path_adapter: NodePathAdapterProtocol) {
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
		this._segments = new DirectoryCommentSegments("/*", "*/", "#", "//");
		this._file_min = new DiagnosticRule("file-min-size");
		this._file_max = new DiagnosticRule("file-max-size");
		this._non_english = new NonEnglishSourceTextRules(new DiagnosticRule("non-english-source-text"));
		this._file_text_scopes = new WeakMap();
		this._integration_rule = new DiagnosticRule(RULE_IDS.e2e_scope);
		this._missing_import_rule = new DiagnosticRule(RULE_IDS.e2e_without_integration_import);
	}

	/** Responsibilities: _file text policy_, _test path policy_. **/
	public append(request: TypeScriptNodeVerificationRequest): void {
		this.append_text_rules(request);
		this.append_test_path(request);
	}
}
