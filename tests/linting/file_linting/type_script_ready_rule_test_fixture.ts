import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { TypeScriptReadyRuleLinter } from "tests/linting/file_linting/type_script_ready_rule_linter";
import type { TypeScriptViolationSnapshot } from "tests/linting/file_linting/types";
import type { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _ready-rule diagnostic comparison_, _source fixture setup_. **/
export class TypeScriptReadyRuleTestFixture {
	private readonly _source_record: LintSourceRecordData;
	private readonly _linter: TypeScriptReadyRuleLinter;

	/** Responsibilities: _diagnostic identity snapshot_. **/
	private violation_snapshots(violations: readonly ViolationContract[]): TypeScriptViolationSnapshot[] {
		return violations.map((violation) => ({
			file: violation.file(),
			line: violation.line(),
			message: violation.message(),
			rule_id: violation.rule_id(),
			scope_category: violation.scope_category(),
		}));
	}

	/** Responsibilities: _ready-rule fixture initialization_. **/
	public constructor(
		file: string,
		text: string,
		source_file_map_cache: SourceFileMapCache,
		ast_options_factory: TypeScriptAstFileFixture,
	) {
		this._linter = new TypeScriptReadyRuleLinter(ast_options_factory);
		const ast_file = ast_options_factory.create(file, text);
		const source_file = ast_file.source_file_node();
		this._source_record = {
			absolute_path: file,
			relative_path: file,
			file_name: new LintFileName(file),
			text,
			normalized_ast: ast_file.normalized(),
			language: TYPESCRIPT_LANGUAGE,
			typescript_ast: ast_file,
			source_resolver: source_file_map_cache.for_map(new Map([[file, source_file]])),
			traversal: new TypeScriptAstTraversal(source_file, ast_options_factory.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
	}

	/** Responsibilities: _file-scoped diagnostic execution_. **/
	public lint(source: LintSourceRecordData): TypeScriptViolationSnapshot[] {
		return this.violation_snapshots(this._linter.lint(source));
	}

	/** Responsibilities: _uncached rule diagnostics_. **/
	public baseline(): TypeScriptViolationSnapshot[] {
		return this.lint(this._source_record);
	}

	/** Responsibilities: _source record access_. **/
	public source_record(): LintSourceRecordData {
		return this._source_record;
	}
}
