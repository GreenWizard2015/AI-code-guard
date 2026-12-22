import {
	MAX_FILE_LINES,
	MIN_FILE_LINES,
	PYTHON_CONFTEST_FILE_NAME,
	TEST_PATH_SUFFIXES,
} from "src/constants";
import { DirectoryCommentSegments } from "src/core/support/directory_comment_segments";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DirectoryFileViolationOptions } from "src/model_types";
import type { FileNameRulesContract, LintStageTimerContract, ModuleDeclarationsRuleContract } from "src/shared_services_protocols";
import type { AstSourceSpan } from "src/types";
import type { ViolationContract } from "src/reporting_protocols";
import { FileNameRules } from "src/rules/support/file_name_rules";
import { RuleParameters } from "src/rule_parameters";
import { RuleParameterName } from "src/types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { DirectoryFileRulesContract } from "src/rules/support/protocols";

/** Responsibilities: _file size diagnostics_, _file name diagnostics_. **/
export class DirectoryFileRules implements DirectoryFileRulesContract {
	private readonly _file_size_rule: DiagnosticRule;
	private readonly _file_max_rule: DiagnosticRule;
	private readonly _directory_comment_segments: DirectoryCommentSegments;
	private readonly _max_file_lines: number;
	private readonly _min_file_lines: number;
	private readonly _module_declarations_rule: ModuleDeclarationsRuleContract;
	private readonly _file_name_rule: FileNameRulesContract;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _maximum file size_. **/
	private append_max_size(violations: ViolationContract[], file: string, text: string): void {
		const line_count = text.split("\n").length;
		if (line_count <= this._max_file_lines) {
			return;
		}
		const parameters = new Map<RuleParameterName, string>([[RuleParameterName.Count, String(line_count)]]);
		violations.push(this._file_max_rule.parameterized_violation(file, 1, new RuleParameters(parameters)));
	}

	/** Responsibilities: _minimum file size_. **/
	private append_minimum_size(
		violations: ViolationContract[],
		file: string,
		text: string,
		docstring_spans: readonly AstSourceSpan[],
		unique_code_category: boolean,
	): void {
		if (this._path_adapter.basename(file) === PYTHON_CONFTEST_FILE_NAME || unique_code_category) {
			return;
		}
		const line_count = this._directory_comment_segments.count_code_lines(text, file.endsWith(".py"), docstring_spans);
		if (line_count < this._min_file_lines) {
			violations.push(this._file_size_rule.violation(file, 1));
		}
	}

	/** Responsibilities: _file-rule initialization_. **/
	public constructor(
		path_adapter: NodePathAdapterProtocol,
		module_declarations_rule: ModuleDeclarationsRuleContract,
	) {
		this._path_adapter = path_adapter;
		this._max_file_lines = MAX_FILE_LINES;
		this._min_file_lines = MIN_FILE_LINES;
		this._file_size_rule = new DiagnosticRule("file-min-size");
		this._file_max_rule = new DiagnosticRule("file-max-size");
		this._directory_comment_segments = new DirectoryCommentSegments("/*", "*/", "#", "//");
		this._file_name_rule = new FileNameRules(new TestPathSyntax(TEST_PATH_SUFFIXES), path_adapter);
		this._module_declarations_rule = module_declarations_rule;
	}

	/** Responsibilities: _file diagnostics_. **/
	public append_file_violations(options: DirectoryFileViolationOptions, stage_timer: LintStageTimerContract): void {
		const { violations, file, text, classes, normalized_ast, docstring_spans, unique_code_category } = options;
		stage_timer.measure("rule.file-max-size", () => this.append_max_size(violations, file, text));
		stage_timer.measure("rule.numeric-file-name", () => this._file_name_rule.append_numeric(violations, file));
		stage_timer.measure("rule.single-class-file-name", () => this._file_name_rule.append(violations, file, classes));
		stage_timer.measure("rule.module-declaration-separation", () =>
			this._module_declarations_rule.append(violations, file, normalized_ast),
		);
		stage_timer.measure("rule.file-min-size", () =>
			this.append_minimum_size(violations, file, text, docstring_spans, unique_code_category),
		);
	}
}
