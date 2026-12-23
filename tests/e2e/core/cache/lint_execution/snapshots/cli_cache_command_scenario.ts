import { type SpawnSyncOptionsWithStringEncoding, spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { LintExecutionCacheRecordSnapshot } from "src/core/cache/lint_execution/snapshots/lint_execution_cache_record_snapshot";
import { PROJECT_ROOT } from "tests/core/constants";
import type { CliCacheE2eFixture } from "tests/e2e/core/cache/lint_execution/snapshots/cli_cache_fixture";
import type { CliCacheMissingRecordOutcome } from "tests/e2e/core/cache/lint_execution/snapshots/types";
import type { CliCacheCommandOutcome, CliCommandOutcome } from "tests/e2e/core/cache/lint_execution/snapshots/types";

/** Responsibilities: _CLI process orchestration_, _cache result comparison_. **/
export class CliCacheCommandScenario {
	private readonly _fixture: CliCacheE2eFixture;
	private readonly _cache_record: string;

	/** Responsibilities: _CLI command execution_. **/
	private execute(command: readonly string[], options: SpawnSyncOptionsWithStringEncoding): CliCommandOutcome {
		const result = spawnSync(process.execPath, [...command], options);
		const output = `${result.stdout}\n${result.stderr}`;
		if (result.error !== undefined) {
			return { process: { kind: "spawn-error", error: result.error }, output };
		}
		if (result.signal !== null) {
			return { process: { kind: "signal", signal: result.signal }, output };
		}
		if (result.status === null) {
			throw new Error("CLI process returned no completion state");
		}
		return { process: { kind: "exit", status: result.status }, output };
	}

	/** Responsibilities: _cache record state_. **/
	private capture_cache_record(
		command: readonly string[],
		options: SpawnSyncOptionsWithStringEncoding,
	): CliCacheCommandOutcome {
		const execution = this.execute(command, options);
		if (!existsSync(this._cache_record)) {
			const missing_record: CliCacheMissingRecordOutcome = { kind: "missing" };
			return { ...execution, cache: missing_record };
		}
		const cache_result: ReturnType<typeof JSON.parse> = JSON.parse(readFileSync(this._cache_record, "utf8"));
		const snapshot = new LintExecutionCacheRecordSnapshot(cache_result);
		return {
			...execution,
			cache: {
				kind: "present",
				result_text: JSON.stringify(cache_result.result),
				violation_count: cache_result.result.violations.length,
				valid: snapshot.valid(),
			},
		};
	}

	/** Responsibilities: _scenario initialization_. **/
	public constructor(fixture: CliCacheE2eFixture) {
		this._fixture = fixture;
		this._cache_record = fixture.cache_record();
	}

	/** Responsibilities: _source CLI cache execution_. **/
	public source_cli(
		arguments_list: readonly string[],
		options: SpawnSyncOptionsWithStringEncoding,
	): CliCacheCommandOutcome {
		const tsconfig_path_key = "TSX_TSCONFIG_PATH";
		const command = [
			join(PROJECT_ROOT, "node_modules", "tsx", "dist", "cli.mjs"),
			join(PROJECT_ROOT, "src", "core", "cli.ts"),
			...arguments_list,
		];
		return this.capture_cache_record(command, {
			...options,
			env: { ...options.env, [tsconfig_path_key]: join(PROJECT_ROOT, "tsconfig.json") },
		});
	}

	/** Responsibilities: _bundled CLI cache execution_. **/
	public bundled_cli(
		launcher: string,
		arguments_list: readonly string[],
		options: SpawnSyncOptionsWithStringEncoding,
	): CliCacheCommandOutcome {
		return this.capture_cache_record([launcher, ...arguments_list], options);
	}

	/** Responsibilities: _CLI bundle construction_. **/
	public build_cli(options: SpawnSyncOptionsWithStringEncoding): CliCommandOutcome {
		return this.execute([join(PROJECT_ROOT, "scripts", "build-cli.mjs")], {
			...options,
			cwd: PROJECT_ROOT,
		});
	}

	/** Responsibilities: _cache record cleanup_. **/
	public clear_cache(): void {
		rmSync(join(this._fixture.root(), ".ai-code-guard", "cache"), { recursive: true, force: true });
	}

	/** Responsibilities: _CLI diagnostic result comparison_. **/
	public results_match(source: CliCacheCommandOutcome, bundled: CliCacheCommandOutcome): boolean {
		if (source.cache.kind === "missing") {
			return false;
		}
		if (bundled.cache.kind === "missing") {
			return false;
		}
		return bundled.cache.result_text === source.cache.result_text;
	}

	/** Responsibilities: _cache presence detection_. **/
	public cache_exists(outcome: CliCacheCommandOutcome): boolean {
		return outcome.cache.kind === "present";
	}

	/** Responsibilities: _cache validity detection_. **/
	public cache_record_valid(outcome: CliCacheCommandOutcome): boolean {
		if (outcome.cache.kind === "missing") {
			return false;
		}
		return outcome.cache.valid;
	}

	/** Responsibilities: _violation count access_. **/
	public violation_count(outcome: CliCacheCommandOutcome): number {
		if (outcome.cache.kind === "missing") {
			return 0;
		}
		return outcome.cache.violation_count;
	}
}
