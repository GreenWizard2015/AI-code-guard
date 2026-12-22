import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PROJECT_ROOT } from "tests/core/constants";

/** Responsibilities: _CLI workspace lifecycle_, _source and launcher fixtures_. **/
export class CliCacheE2eFixture {
	private readonly _root: string;

	/** Responsibilities: _CLI cache workspace initialization_. **/
	public constructor(prefix: string) {
		this._root = mkdtempSync(join(tmpdir(), prefix));
	}

	/** Responsibilities: _CLI cache workspace path_. **/
	public root(): string {
		return this._root;
	}

	/** Responsibilities: _CLI cache record path_. **/
	public cache_record(): string {
		return join(this._root, ".ai-code-guard", "cache", "lint-execution", "lint-result.json");
	}

	/** Responsibilities: _CLI source fixture creation_. **/
	public write_source(name: string, contents: string): void {
		const source = join(this._root, "src");
		mkdirSync(source, { recursive: true });
		writeFileSync(join(source, name), contents);
	}

	/** Responsibilities: _CLI bundle launcher_. **/
	public create_launcher(name: string): string {
		const launcher = join(this._root, name);
		symlinkSync(join(PROJECT_ROOT, "bin", "ai-code-guard.mjs"), launcher);
		return launcher;
	}

	/** Responsibilities: _CLI cache workspace cleanup_. **/
	public cleanup(): void {
		rmSync(this._root, { recursive: true, force: true });
	}
}
