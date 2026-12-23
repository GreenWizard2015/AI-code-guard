import { RULE_DATA_BY_ID } from "constants/constants";
import { ViolationValue } from "src/model/violation_value";
import type { TaskReportingMemoryFixture } from "tests/bridge/ts/core/support/task-reporting-memory-fixture";
import type { TaskReportingMemoryWorkspace } from "tests/bridge/ts/core/support/task-reporting-memory-workspace";
import type { TaskDocuments } from "tests/core/types";

/** Responsibilities: _task reporting test scenario_, _reporting fixture data_. **/
export class TaskReportingScenario {
	private readonly _fixture_factory: TaskReportingMemoryFixture;

	/** Responsibilities: _task reporting scenario initialization_. **/
	public constructor(fixture_factory: TaskReportingMemoryFixture) {
		this._fixture_factory = fixture_factory;
	}

	/** Responsibilities: _reporting input files_. **/
	public reporting_files(): ReadonlyMap<string, string> {
		const files = new Map<string, string>();
		files.set("a.ts", "const first = 1;\nconst second = 2;\nconst third = 3;\n");
		files.set("b.ts", "const first = 1;\n");
		return files;
	}

	/** Responsibilities: _reporting input violations_. **/
	public reporting_violations(): ViolationValue[] {
		return [
			this.violation("a.ts", 1, "parse-error"),
			this.violation("a.ts", 2, "parse-error"),
			this.violation("a.ts", 3, "class-size"),
			this.violation("a.ts", 1, "unused-file"),
			this.violation("b.ts", 1, "parse-error"),
			this.violation("b.ts", 1, "unused-file"),
		];
	}

	/** Responsibilities: _individual reporting violation_. **/
	public violation(file: string, line: number, rule_id: string): ViolationValue {
		const rule_data = RULE_DATA_BY_ID.get(rule_id);
		if (rule_data === undefined) {
			throw new Error(`Unknown fixture rule "${rule_id}".`);
		}
		return new ViolationValue({
			file,
			line,
			message: `${rule_id} message`,
			hint: `${rule_id} hint`,
			rule_id,
			scope_category: rule_data.scope_category,
		});
	}

	/** Responsibilities: _reporting workspace creation_. **/
	public create_fixture(files: ReadonlyMap<string, string>): TaskReportingMemoryWorkspace {
		return this._fixture_factory.create(files);
	}

	/** Responsibilities: _task document access_. **/
	public documents(fixture: TaskReportingMemoryWorkspace, output: string): TaskDocuments {
		return {
			output,
			report_details: fixture.task_text("report.md"),
			report: fixture.task_text("report.md"),
		};
	}
}
