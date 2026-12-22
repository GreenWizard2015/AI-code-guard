# e2e-without-integration-import

Description: Move a TypeScript test outside `e2e` when that specific test uses neither an integration module listed by [`e2e-scope`](e2e-scope.md) nor an imported helper under `tests/**/e2e/**`. Attribute helper imports to the test that uses the imported binding; unused and side-effect-only imports do not count. Split files that mix E2E tests and ordinary tests.

## Bad

```ts
// File: src/domain/status.ts
export class Status {
	private readonly _value: string;
	private readonly _normalized_values: Map<string, string>;
	public constructor(value: string) {
		this._value = value;
		this._normalized_values = new Map();
	}
	public normalized(): string {
		const cached_value = this._normalized_values.get(this._value);
		if (cached_value !== undefined) {
			return cached_value;
		}
		const normalized_value = this._value.trim().toLowerCase();
		this._normalized_values.set(this._value, normalized_value);
		return normalized_value;
	}
	public ready(): boolean {
		return this.normalized() === "ready";
	}
	public label(prefix: string): string {
		return `${prefix.trim()}: ${this.normalized()}`;
	}
	public contains(fragment: string): boolean {
		return this.normalized().includes(fragment.trim().toLowerCase());
	}
	public report(): string {
		return [this.normalized(), String(this.ready()), this.label("Status"), String(this.contains("ead"))].join(" ");
	}
}
// File: tests/domain/e2e/status.test.ts
import { Status } from "src/domain/status";
describe("Status", () => {
	test("normalizes a value", () => { // <- error
		const status = new Status(" READY ");
		const value = status.normalized();
		expect(value).toBe("ready");
	});
	test("classifies ready", () => { // <- error
		const status = new Status("ready");
		const value = status.ready();
		expect(value).toBe(true);
	});
});
// File: cli.ts
import { Status } from "src/domain/status";
(() => {
	const status = new Status(" READY ");
	console.log(status.report());
})();
```

## Good

```ts
// File: src/domain/status.ts
export class Status {
	private readonly _value: string;
	private readonly _normalized_values: Map<string, string>;
	public constructor(value: string) {
		this._value = value;
		this._normalized_values = new Map();
	}
	public normalized(): string {
		const cached_value = this._normalized_values.get(this._value);
		if (cached_value !== undefined) {
			return cached_value;
		}
		const normalized_value = this._value.trim().toLowerCase();
		this._normalized_values.set(this._value, normalized_value);
		return normalized_value;
	}
	public ready(): boolean {
		return this.normalized() === "ready";
	}
	public label(prefix: string): string {
		return `${prefix.trim()}: ${this.normalized()}`;
	}
	public contains(fragment: string): boolean {
		return this.normalized().includes(fragment.trim().toLowerCase());
	}
	public report(): string {
		return [this.normalized(), String(this.ready()), this.label("Status"), String(this.contains("ead"))].join(" ");
	}
}
// File: tests/domain/status.test.ts
import { Status } from "src/domain/status";
describe("Status", () => {
	test("normalizes a value", () => {
		const status = new Status(" READY ");
		const value = status.normalized();
		expect(value).toBe("ready");
	});
	test("classifies ready", () => {
		const status = new Status("ready");
		const value = status.ready();
		expect(value).toBe(true);
	});
});
// File: cli.ts
import { Status } from "src/domain/status";
(() => {
	const status = new Status(" READY ");
	console.log(status.report());
})();
```
