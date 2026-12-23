import type { ViolationContract } from "src/reporting_protocols";
import type { TestFixture } from "tests/core/test-fixture";
import type { LanguageParityDirectCaseRunner } from "tests/e2e/language-parity/language_parity_direct_case_runner";
import type { DirectCase, LanguageParityCaseRunnerContract, ProjectCase } from "tests/language-parity/protocols";

/** Responsibilities: _direct parity cases execution_, _architecture parity cases execution_, _parity cases execution projection_. **/
export class LanguageParityCaseRunner implements LanguageParityCaseRunnerContract {
	private readonly _fixture: TestFixture;
	private readonly _direct_cases: LanguageParityDirectCaseRunner;

	/** Responsibilities: _rule presence check_. **/
	private has_rule(violations: readonly ViolationContract[], rule_id: string): boolean {
		for (const violation of violations) {
			if (violation.rule_id() === rule_id) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _cross-language rule comparison_. **/
	private pair(
		typescript_violations: readonly ViolationContract[],
		python_violations: readonly ViolationContract[],
		rule_id: string,
	): boolean[] {
		return [this.has_rule(typescript_violations, rule_id), this.has_rule(python_violations, rule_id)];
	}

	/** Responsibilities: _project fixture source materialization_. **/
	private project_files(sources: ReadonlyMap<string, string>): ReturnType<typeof Object.fromEntries<string>> {
		return Object.fromEntries(sources);
	}

	/** Responsibilities: _language parity fixture initialization_. **/
	public constructor(fixture: TestFixture, direct_cases: LanguageParityDirectCaseRunner) {
		this._fixture = fixture;
		this._direct_cases = direct_cases;
	}

	/** Responsibilities: _direct TypeScript Python comparison_. **/
	public direct_results(cases: readonly DirectCase[]): boolean[][] {
		return this._direct_cases.direct_results(cases, (typescript_violations, python_violations, rule_id) =>
			this.pair(typescript_violations, python_violations, rule_id),
		);
	}

	/** Responsibilities: _architecture fixture results comparison_. **/
	public architecture_results(cases: readonly DirectCase[]): boolean[][] {
		return cases.map((item) => {
			const typescript_violations = this._fixture.collect_fixture_violations({ "sample.ts": item.typescript });
			const python_violations = this._fixture.collect_fixture_violations({ "sample.py": item.python });
			return this.pair(typescript_violations, python_violations, item.rule_id);
		});
	}

	/** Responsibilities: _fixture results comparison projection_. **/
	public project_results(cases: readonly ProjectCase[]): boolean[][] {
		return cases.map((item) => {
			const typescript_files = this.project_files(item.typescript);
			const python_files = this.project_files(item.python);
			const typescript_violations = this._fixture.collect_fixture_violations(typescript_files);
			const python_violations = this._fixture.collect_fixture_violations(python_files);
			return this.pair(typescript_violations, python_violations, item.rule_id);
		});
	}
}
