import { basename } from "node:path";
import { TEST_PATH_SUFFIXES } from "src/constants";
import { MAX_FILE_LINES, MIN_FILE_LINES } from "src/constants";
import { DirectoryCommentSegments } from "src/core/support/directory_comment_segments";
import type { IOContract } from "src/io/protocols";
import type { AstClassNode, NormalizedAstFile } from "src/model/ast/normalized_ast_types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DirectoryFileViolationOptions } from "src/model_types";
import type { DirectoryFileSet } from "src/project_analysis_types";
import type { RuleContract } from "src/reporting_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import {
	MODULE_CONSTANT_FILES,
	MODULE_DECLARATION_FILES,
	MODULE_PROTOCOL_FILES,
	MODULE_TYPE_FILES,
} from "src/rules/constants";
import { AiCodeGuardIgnoreRule } from "src/rules/support/directory_structure/ai_code_guard_ignore_rule";
import { DirectoryStructureRules } from "src/rules/support/directory_structure/directory_structure_rules";
import { FileNameRules } from "src/rules/support/file_name_rules";
import { ModuleDeclarationsRule } from "src/rules/support/module_declarations_rule";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type {
	DirectoryRulesContract,
	FileNameRulesContract,
	ModuleDeclarationsRuleContract,
} from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import { TestPathSyntax } from "src/test_path_syntax";
import { RuleParameterName, RuleParameters } from "src/types";

/** Responsibilities: _directory structure_, _directory diagnostics_. **/
export class DirectoryRules implements DirectoryRulesContract {
	private readonly _file_size_rule: RuleContract;
	private readonly _file_max_rule: RuleContract;
	private readonly _directory_comment_segments: DirectoryCommentSegments;
	private readonly _max_file_lines: number;
	private readonly _min_file_lines: number;
	private readonly _module_declarations_rule: ModuleDeclarationsRuleContract;
	private readonly _file_name_rule: FileNameRulesContract;
	private readonly _ignore_rule: AiCodeGuardIgnoreRule;
	private readonly _file_io: IOContract;

	/** Responsibilities: _maximum file-size violations addition_. **/
	private append_file_max(violations: ViolationContract[], file: string, text: string): void {
		const raw_line_count = text.split("\n").length;
		if (raw_line_count <= this._max_file_lines) {
			return;
		}
		violations.push(
			this._file_max_rule.parameterized_violation(
				file,
				1,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Count, String(raw_line_count)]])),
			),
		);
	}

	/** Responsibilities: _aggregation size violations directory_. **/
	private append_file_size(options: DirectoryFileViolationOptions): void {
		const { violations, file, text, docstring_spans, unique_code_category } = options;
		if (basename(file) === "conftest.py") {
			return;
		}
		if (unique_code_category) {
			return;
		}
		const line_count = this._directory_comment_segments.count_code_lines(text, file.endsWith(".py"), docstring_spans);
		if (line_count >= this._min_file_lines) {
			return;
		}
		violations.push(this._file_size_rule.violation(file, 1));
	}

	/** Responsibilities: _aggregation configuration file-size diagnostics_. **/
	/** Responsibilities: _directory rule initialization_. **/
	public constructor(file_io: IOContract, source_io: ProjectSourceIOContract) {
		this._file_io = file_io;
		this._max_file_lines = MAX_FILE_LINES;
		this._min_file_lines = MIN_FILE_LINES;
		this._file_size_rule = new DiagnosticRule("file-min-size");
		this._file_max_rule = new DiagnosticRule("file-max-size");
		this._directory_comment_segments = new DirectoryCommentSegments("/*", "*/", "#", "//");
		this._file_name_rule = new FileNameRules(new TestPathSyntax(TEST_PATH_SUFFIXES));
		this._module_declarations_rule = new ModuleDeclarationsRule(
			MODULE_DECLARATION_FILES,
			MODULE_CONSTANT_FILES,
			MODULE_TYPE_FILES,
			MODULE_PROTOCOL_FILES,
		);
		this._ignore_rule = new AiCodeGuardIgnoreRule(source_io);
	}

	/** Responsibilities: _directory file violation collection_. **/
	public append_file_violation(options: DirectoryFileViolationOptions, stage_timer: LintStageTimerContract): void {
		const { violations, file, text, normalized_ast } = options;
		stage_timer.measure("rule.file-max-size", () => this.append_file_max(violations, file, text));
		stage_timer.measure("rule.numeric-file-name", () => this._file_name_rule.append_numeric(violations, file));
		stage_timer.measure("rule.single-class-file-name", () =>
			this._file_name_rule.append(violations, file, normalized_ast.source.classes),
		);
		stage_timer.measure("rule.module-declaration-separation", () =>
			this._module_declarations_rule.append(violations, file, normalized_ast),
		);
		stage_timer.measure("rule.file-min-size", () => this.append_file_size(options));
	}

	/** Responsibilities: _collection directory-level file-size violations_. **/
	public collect_directory_violations(
		files: string[],
		repo_root: string,
		class_counts: ReadonlyMap<string, readonly AstClassNode[]>,
		source_asts: ReadonlyMap<string, NormalizedAstFile>,
		directory_files: DirectoryFileSet,
	): ViolationContract[] {
		const directory_structure_rules = new DirectoryStructureRules(
			directory_files,
			this._file_io,
			this._module_declarations_rule,
		);

		const violations: ViolationContract[] = [];
		if (!directory_files.virtual_project) {
			this._ignore_rule.append(violations, repo_root);
		}
		directory_structure_rules.append_directory_violations(violations, files, repo_root, class_counts, source_asts);
		return violations;
	}
}
