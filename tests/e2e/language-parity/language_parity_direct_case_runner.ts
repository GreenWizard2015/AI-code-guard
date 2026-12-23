import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import type { PythonAstParserEndToEndFixture } from "tests/e2e/core/python-ast/python_ast_parser_end_to_end_fixture";
import type { LanguageParityDirectLinterFactory } from "tests/e2e/language-parity/language_parity_direct_linter_factory";
import { LanguageParityDirectSourceFactory } from "tests/e2e/language-parity/language_parity_direct_source_factory";
import type { CallableRulePair, DirectCase } from "tests/language-parity/protocols";

/** Responsibilities: _direct parity fixture initialization_, _direct case execution_, _result aggregation_. **/
export class LanguageParityDirectCaseRunner {
	private readonly _sources: LanguageParityDirectSourceFactory;
	private readonly _linters: LanguageParityDirectLinterFactory;

	/** Responsibilities: _direct parity fixture initialization_. **/
	public constructor(
		end_to_end_fixture: PythonAstParserEndToEndFixture,
		linters: LanguageParityDirectLinterFactory,
		source_file_map_cache: SourceFileMapCache,
	) {
		this._sources = new LanguageParityDirectSourceFactory(end_to_end_fixture.parser(), source_file_map_cache);
		this._linters = linters;
	}

	/** Responsibilities: _direct language parity comparison_. **/
	public direct_results(cases: readonly DirectCase[], pair: CallableRulePair): boolean[][] {
		return cases.map((item) => {
			const typescript_source = this._sources.create(`${item.rule_id}.ts`, item.typescript, false);
			const python_source = this._sources.create(`${item.rule_id}.py`, item.python, true);
			const typescript_linter = this._linters.create(typescript_source);
			const python_linter = this._linters.create(python_source);
			return pair(
				typescript_linter.lint_typescript(typescript_source.source_ast, new LintStageTimer()),
				python_linter.lint_python(python_source.source_ast, new LintStageTimer()),
				item.rule_id,
			);
		});
	}
}
