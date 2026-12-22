# test-hidden-operations

Description: At module and suite scope, TypeScript test files may contain imports, `describe` suites, and test cases only. Do not define shared variables, helper functions/classes/methods, or setup/teardown hooks. Create dependencies and clean them up in each test body. This also forbids Jest, Vitest, and Mocha hooks (`before`, `after`, `beforeEach`, `afterEach`, `beforeAll`, `afterAll`, `beforeTests`, `afterTests`) and setup/teardown calls (`setup`, `teardown`, `setUp`, `tearDown`), including aliases and namespace-qualified calls. Local values inside a test body are allowed.

Parameterized tests such as Jest `test.each(...)` are allowed; their case values are explicit inputs to the test callback.

## Bad

```ts
// File: tests/value.test.ts
let value = "";
beforeEach(() => { value = "ready"; }); // <- error

describe("value", () => {
	test("is ready", () => {
		expect(value).toBe("ready");
	});
});
```

## Good

Create the value, collaborators, and cleanup directly in each `test` callback. Keep all
assertions for that behavior in the same callback so the test has no lifecycle dependency.

```ts
// File: src/domain/label_value.ts
/** Responsibilities: _label value behavior_. **/
export class LabelValue {
	private readonly _value: string;
	private readonly _reports: string[];
	/** Responsibilities: _label value initialization_. **/
	public constructor(value: string) { this._value = value; this._reports = []; }
	/** Responsibilities: _label normalization_. **/
	public normalized(): string { return this._value.trim().toLowerCase(); }
	/** Responsibilities: _label word counting_. **/
	public word_count(): number { return this.normalized().split(/\s+/u).length; }
	/** Responsibilities: _label content classification_. **/
	public contains_text(): boolean { return this.normalized().length > 0; }
	/** Responsibilities: _label report history_. **/
	public report(normalized: string, word_count: number): string {
		const label = `State: ${normalized} (${word_count})`;
		this._reports.push(label);
		console.log(label);
		return label;
	}
	/** Responsibilities: _label report count_. **/
	public report_count(): number { return this._reports.length; }
}
// File: tests/domain/label_value.test.ts
import { LabelValue } from "src/domain/label_value";

describe("value", () => {
	test("normalizes and counts words", () => {
		const value = new LabelValue(" READY ");
		const normalized = value.normalized();
		const word_count = value.word_count();
		const contains_text = value.contains_text();
		expect({ normalized, word_count, contains_text }).toEqual({ normalized: "ready", word_count: 1, contains_text: true });
	});
	test("reports a prefixed value", () => {
		const value = new LabelValue("ready");
		const normalized = value.normalized();
		const word_count = value.word_count();
		const label = value.report(normalized, word_count);
		const report_count = value.report_count();
		expect({ label, report_count }).toEqual({ label: "State: ready (1)", report_count: 1 });
	});
});
// File: cli.ts
import { LabelValue } from "src/domain/label_value";

(() => {
	const first = new LabelValue("ready");
	const second = new LabelValue("done");
	const first_label = first.normalized();
	const first_count = first.word_count();
	const has_content = first.contains_text();
	if (has_content) { first.report(first_label, first_count); }
	second.report(second.normalized(), second.word_count());
	const report_count = first.report_count();
})();
```
