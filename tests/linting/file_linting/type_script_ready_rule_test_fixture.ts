import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TYPE_SCRIPT_READY_RULE_KINDS } from "src/core/project-context/constants";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptNamingRules } from "src/type_script_naming_rules";
import { TypeScriptValueNodeVerifier } from "src/type_script_value_node_verifier";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import type { ReadyRuleCaptureCoverage, TypeScriptViolationSnapshot } from "tests/linting/file_linting/types";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

/** Responsibilities: _ready-rule diagnostic comparison_, _source fixture setup_. **/
export class TypeScriptReadyRuleTestFixture {
	private readonly _source_record: LintSourceRecordData;

	/** Responsibilities: _diagnostic identity snapshot_. **/
	private violation_snapshots(violations: readonly ViolationContract[]): TypeScriptViolationSnapshot[] {
		return violations.map((violation) => ({
			file: violation.file(),
			line: violation.line(),
			message: violation.message(),
			rule_id: violation.rule_id(),
			priority: violation.priority(),
		}));
	}

	/** Responsibilities: _ready-rule fixture initialization_. **/
	public constructor(file: string, text: string) {
		const source_file_map_cache = new SourceFileMapCache();
		const ast_file = new TypeScriptAstFile(file, text);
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
			traversal: new TypeScriptAstTraversal(source_file),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
	}

	/** Responsibilities: _ready-rule result coverage_. **/
	public capture_counts(source: LintSourceRecordData): ReadyRuleCaptureCoverage {
		const results = source.precomputed_rule_results;
		let value_total = 0;
		let value_captured = 0;
		let naming_total = 0;
		let naming_captured = 0;
		if (!results.precomputed()) {
			return {
				value: { total: value_total, captured: value_captured },
				naming: { total: naming_total, captured: naming_captured },
			};
		}
		const value_name = TypeScriptValueNodeVerifier.name;
		const naming_name = TypeScriptNamingRules.name;
		const operation = (): void => {};
		source.traversal.visit((frame) => {
			const node = frame.node;
			if (TYPE_SCRIPT_READY_RULE_KINDS.value.has(node.kind)) {
				value_total += 1;
				const captured = results.apply({ violations: [], rule: value_name, node, operation });
				if (captured) {
					value_captured += 1;
				}
			}
			if (TYPE_SCRIPT_READY_RULE_KINDS.naming.has(node.kind)) {
				naming_total += 1;
				const captured = results.apply({ violations: [], rule: naming_name, node, operation });
				if (captured) {
					naming_captured += 1;
				}
			}
		});
		return {
			value: { total: value_total, captured: value_captured },
			naming: { total: naming_total, captured: naming_captured },
		};
	}

	/** Responsibilities: _file-scoped diagnostic execution_. **/
	public lint(source: LintSourceRecordData): TypeScriptViolationSnapshot[] {
		const source_ast = new SourceFileAst({
			file: source.relative_path,
			text: source.text,
			normalized_ast: source.normalized_ast,
			source_file: source.typescript_ast.source_file_node(),
			source_resolver: source.source_resolver,
			traversal: source.traversal,
			precomputed_rule_results: source.precomputed_rule_results,
		});
		const context = new ASTVerifierTestContext({
			source_file: source.typescript_ast.source_file_node(),
			project_names: [],
		});
		const linter = new CodingRuleLinter(
			context.state().project.rule_scope,
			process.cwd(),
			new SourceText(),
			EMPTY_PROJECT_NAMES,
		);
		return this.violation_snapshots(linter.lint_typescript(source_ast, new LintStageTimer()));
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
