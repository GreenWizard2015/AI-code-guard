# e2e-scope

Description: Put every TypeScript file below `tests/` that loads a listed module at runtime in an `e2e` directory. A listed package root also covers its submodules; an unused runtime import still marks the file. Type-only imports do not count. Calls through `process.getBuiltinModule(...)`, aliases of that method, and recognized `require`/`createRequire` loaders use the same module list. For the per-test reverse requirement, see `e2e-without-integration-import`.

## Marked imports

- `node:child_process`
- `node:dgram`
- `node:fs`
- `node:fs/promises`
- `node:http`
- `node:https`
- `node:net`
- `node:os`
- `node:tls`
- `@playwright/test`
- `amqplib`
- `axios`
- `cypress`
- `execa`
- `got`
- `kafkajs`
- `mongodb`
- `mysql2`
- `playwright`
- `pg`
- `puppeteer`
- `puppeteer-core`
- `selenium-webdriver`
- `socket.io-client`
- `undici`
- `ws`

## Bad

```ts
// File: src/filesystem/file_reader.ts
export class FileReader {
	private readonly _content: string;
	public constructor(content: string) {
		this._content = content;
	}
	public content(): string {
		return this._content.trim();
	}
	public ready(): boolean {
		return this.content().length > 0;
	}
	public label(prefix: string): string {
		return `${prefix}: ${this.content()}`;
	}
}
// File: tests/filesystem/file_reader.test.ts
import { FileReader } from "src/filesystem/file_reader";
import "node:child_process"; // <- error
describe("FileReader", () => {
	test("reads content", () => {
		const reader = new FileReader("ready");
		const content = reader.content();
		expect(content).toBe("ready");
	});
});
// File: cli.ts
import { FileReader } from "src/filesystem/file_reader";
const reader = new FileReader("ready");
console.log(reader.ready());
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
		return this.normalized() === 'ready';
	}
	public label(prefix: string): string {
		const clean_prefix = prefix.trim();
		const status_value = this.normalized();
		return `${clean_prefix}: ${status_value}`;
	}
	public contains(fragment: string): boolean {
		const normalized_fragment = fragment.trim().toLowerCase();
		const status_value = this.normalized();
		if (normalized_fragment.length === 0) {
			return false;
		}
		return status_value.includes(normalized_fragment);
	}
}
// File: tests/domain/e2e/status.test.ts
import { Status } from "src/domain/status";
import { readFileSync } from "node:fs";

describe('Status', () => {
	test('normalizes a value', () => {
		const package_json = readFileSync("package.json", "utf8");
		const status = new Status(' READY ');
		const value = status.normalized();
		const result = { value, has_package_content: package_json.length > 0 };
		expect(result).toEqual({
			value: 'ready',
			has_package_content: true,
		});
	});
	test('labels the normalized status', () => {
		const package_json = readFileSync("package.json", "utf8");
		const status = new Status(' READY ');
		const label = status.label('State');
		const result = { label, has_package_content: package_json.length > 0 };
		expect(result).toEqual({ label: 'State: ready', has_package_content: true });
	});
	test('reports readiness for a status', () => {
		const package_json = readFileSync("package.json", "utf8");
		const status = new Status('ready');
		const ready = status.ready();
		const result = { ready, has_package_content: package_json.length > 0 };
		expect(result).toEqual({ ready: true, has_package_content: true });
	});
});
// File: cli.ts
import { Status } from 'src/domain/status';
(function () {
	const status = new Status(' READY ');
	console.log(status.normalized(), status.ready(), status.label('State'), status.contains('ead'));
})();
```

