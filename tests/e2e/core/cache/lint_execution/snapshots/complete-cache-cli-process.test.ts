import { existsSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { LintExecutionCacheRecordSnapshot } from "src/core/cache/lint_execution/snapshots/lint_execution_cache_record_snapshot";
import { PROJECT_ROOT } from "tests/core/constants";
import { CliCacheCommandScenario } from "tests/e2e/core/cache/lint_execution/snapshots/cli_cache_command_scenario";
import { CliCacheE2eFixture } from "tests/e2e/core/cache/lint_execution/snapshots/cli_cache_fixture";
import type { CliCacheCommandOutcome } from "tests/e2e/core/cache/lint_execution/snapshots/types";

describe("complete cache CLI process", () => {
	test("builds the CLI bundle", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-bundle-");
		const scenario = new CliCacheCommandScenario(fixture);
		const launcher_path = join(PROJECT_ROOT, "bin", "ai-code-guard.mjs");
		let build_process: CliCacheCommandOutcome["process"];
		let launcher_exists = false;
		try {
			rmSync(launcher_path, { force: true });
			build_process = scenario.build_cli({ encoding: "utf8" }).process;
			launcher_exists = existsSync(launcher_path);
		} finally {
			fixture.cleanup();
		}
		expect({ build_process, launcher_exists }).toEqual({
			build_process: { kind: "exit", status: 0 },
			launcher_exists: true,
		});
	}, 30000);

	test("preserves source diagnostics in a bundled CLI outside its installation", () => {
		const node_options_key = "NODE_OPTIONS";
		const fixture = new CliCacheE2eFixture("ai-code-guard-bundle-");
		const scenario = new CliCacheCommandScenario(fixture);
		const bundle_options = {
			cwd: tmpdir(),
			encoding: "utf8" as const,
			env: {
				...process.env,
				NODE_ENV: "production",
				[node_options_key]: [process.env[node_options_key], "--preserve-symlinks-main"].filter(Boolean).join(" "),
			},
		};
		let build_process: CliCacheCommandOutcome["process"];
		let source_run: CliCacheCommandOutcome;
		let bundle_run: CliCacheCommandOutcome;
		try {
			fixture.write_source("example.ts", "export const value = ;\n");
			build_process = scenario.build_cli({ encoding: "utf8" }).process;
			source_run = scenario.source_cli(["--root", fixture.root(), "--batch-size", "10000"], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			scenario.clear_cache();
			bundle_run = scenario.bundled_cli(
				fixture.create_launcher("guard-bin"),
				["--root", fixture.root(), "--batch-size", "10000"],
				bundle_options,
			);
		} finally {
			fixture.cleanup();
		}
		expect({
			build_process,
			processes: [source_run.process, bundle_run.process],
			results_match: scenario.results_match(source_run, bundle_run),
			cache_records_valid: [scenario.cache_record_valid(source_run), scenario.cache_record_valid(bundle_run)],
		}).toEqual({
			build_process: { kind: "exit", status: 0 },
			processes: [
				{ kind: "exit", status: 1 },
				{ kind: "exit", status: 1 },
			],
			results_match: true,
			cache_records_valid: [true, true],
		});
	}, 30000);

	test("writes complete cache results before the source CLI returns diagnostics", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-cli-");
		const scenario = new CliCacheCommandScenario(fixture);
		const fixture_root = fixture.root();
		let source_run: CliCacheCommandOutcome;
		let cache_record_valid = false;
		try {
			fixture.write_source("example.ts", "export const value = ;\n");
			source_run = scenario.source_cli(["--root", fixture_root], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			const cached_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cached_record);
			cache_record_valid = cache_snapshot.valid();
		} finally {
			fixture.cleanup();
		}
		expect({
			process: source_run.process,
			cache_exists: scenario.cache_exists(source_run),
			has_violations: scenario.violation_count(source_run) > 0,
			cache_record_valid,
		}).toEqual({
			process: { kind: "exit", status: 1 },
			cache_exists: true,
			has_violations: true,
			cache_record_valid: true,
		});
	});

	test("returns a parse failure for invalid Python source", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-python-parse-");
		const scenario = new CliCacheCommandScenario(fixture);
		let process_state: CliCacheCommandOutcome["process"];
		let cache_record_valid = false;
		try {
			fixture.write_source("broken.py", "def broken(:\n    pass\n");
			const outcome = scenario.source_cli(["--root", fixture.root()], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			process_state = outcome.process;
			const cached_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cached_record);
			cache_record_valid = cache_snapshot.valid();
		} finally {
			fixture.cleanup();
		}
		expect({ process_state, cache_record_valid }).toEqual({
			process_state: { kind: "exit", status: 1 },
			cache_record_valid: true,
		});
	});

	test("stores the Python parse error rule in the source CLI cache", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-python-parse-rule-");
		const fixture_root = fixture.root();
		const scenario = new CliCacheCommandScenario(fixture);
		let cached_rule_ids: string[] = [];
		let cache_record_valid = false;
		try {
			fixture.write_source("broken.py", "def broken(:\n    pass\n");
			scenario.source_cli(["--root", fixture_root], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			const cached_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cached_record);
			cache_record_valid = cache_snapshot.valid();
			cached_rule_ids = cached_record.result.violations.map((violation: { rule_id: string }) => violation.rule_id);
		} finally {
			fixture.cleanup();
		}
		expect({ cached_rule_ids, cache_record_valid }).toEqual({
			cached_rule_ids: expect.arrayContaining(["parse-error"]),
			cache_record_valid: true,
		});
	});

	test("stores a valid cache record for Python parse diagnostics", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-python-parse-cache-");
		const fixture_root = fixture.root();
		const scenario = new CliCacheCommandScenario(fixture);
		let cache_record_valid = false;
		try {
			fixture.write_source("broken.py", "def broken(:\n    pass\n");
			scenario.source_cli(["--root", fixture_root], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			const cached_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cached_record);
			cache_record_valid = cache_snapshot.valid();
		} finally {
			fixture.cleanup();
		}
		expect(cache_record_valid).toBe(true);
	});
});
