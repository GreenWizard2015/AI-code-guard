import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { LintExecutionCacheRecordSnapshot } from "src/core/cache/lint_execution/snapshots/lint_execution_cache_record_snapshot";
import { CliCacheCommandScenario } from "tests/e2e/core/cache/lint_execution/snapshots/cli_cache_command_scenario";
import { CliCacheE2eFixture } from "tests/e2e/core/cache/lint_execution/snapshots/cli_cache_fixture";
import type { CliCacheCommandOutcome } from "tests/e2e/core/cache/lint_execution/snapshots/types";

describe("complete cache CLI bundle", () => {
	test("preserves diagnostics outside the installation", () => {
		const node_options_key = "NODE_OPTIONS";
		const fixture = new CliCacheE2eFixture("ai-code-guard-bundle-");
		const scenario = new CliCacheCommandScenario(fixture);
		const fixture_root = fixture.root();
		const launcher_alias = join(fixture_root, "guard-bin");
		const lint_arguments = ["--root", fixture_root, "--batch-size", "10000"];
		const child_options = {
			cwd: tmpdir(),
			encoding: "utf8" as const,
			env: { ...process.env, NODE_ENV: "production" },
		};
		const bundle_options = {
			...child_options,
			env: {
				...child_options.env,
				[node_options_key]: [process.env[node_options_key], "--preserve-symlinks-main"].filter(Boolean).join(" "),
			},
		};
		let build_process: CliCacheCommandOutcome["process"];
		let source_run: CliCacheCommandOutcome;
		let bundle_run: CliCacheCommandOutcome;
		try {
			fixture.create_launcher("guard-bin");
			fixture.write_source("example.ts", "export const value = ;\n");
			fixture.write_source("example.py", "class First: pass\nclass Second: pass\n");
			const build = scenario.build_cli({ encoding: "utf8" });
			build_process = build.process;
			source_run = scenario.source_cli(lint_arguments, child_options);
			scenario.clear_cache();
			bundle_run = scenario.bundled_cli(launcher_alias, lint_arguments, bundle_options);
		} finally {
			fixture.cleanup();
		}
		expect({
			build_process,
			source_process: source_run.process,
			bundle_process: bundle_run.process,
			source_output: source_run.output,
			bundle_output: bundle_run.output,
			source_cache_exists: scenario.cache_exists(source_run),
			bundle_cache_exists: scenario.cache_exists(bundle_run),
			results_match: scenario.results_match(source_run, bundle_run),
			source_record_valid: scenario.cache_record_valid(source_run),
			bundle_record_valid: scenario.cache_record_valid(bundle_run),
			has_violations: scenario.violation_count(bundle_run) > 0,
		}).toMatchObject({
			build_process: { kind: "exit", status: 0 },
			source_process: { kind: "exit", status: 1 },
			bundle_process: { kind: "exit", status: 1 },
			source_cache_exists: true,
			bundle_cache_exists: true,
			results_match: true,
			source_record_valid: true,
			bundle_record_valid: true,
			has_violations: true,
		});
	}, 30000);

	test("returns a parse failure for invalid TypeScript source", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-parse-");
		const fixture_root = fixture.root();
		const scenario = new CliCacheCommandScenario(fixture);
		let source_run: CliCacheCommandOutcome;
		let cache_record_valid = false;
		try {
			fixture.write_source("broken.ts", "export const value = ;\n");
			source_run = scenario.source_cli(["--root", fixture_root], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			const cache_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cache_record);
			cache_record_valid = cache_snapshot.valid();
		} finally {
			fixture.cleanup();
		}
		expect({ process: source_run.process, cache_record_valid }).toEqual({
			process: { kind: "exit", status: 1 },
			cache_record_valid: true,
		});
	});

	test("stores the TypeScript parse error rule in the source CLI cache", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-parse-rule-");
		const fixture_root = fixture.root();
		const scenario = new CliCacheCommandScenario(fixture);
		let cached_rule_ids: string[] = [];
		try {
			fixture.write_source("broken.ts", "export const value = ;\n");
			scenario.source_cli(["--root", fixture_root], {
				cwd: tmpdir(),
				encoding: "utf8",
				env: { ...process.env, NODE_ENV: "production" },
			});
			const cached_record = JSON.parse(readFileSync(fixture.cache_record(), "utf8"));
			const cache_snapshot = new LintExecutionCacheRecordSnapshot(cached_record);
			cached_rule_ids = cached_record.result.violations.map((violation: { rule_id: string }) => violation.rule_id);
			if (!cache_snapshot.valid()) {
				cached_rule_ids = [];
			}
		} finally {
			fixture.cleanup();
		}
		expect(cached_rule_ids).toContain("parse-error");
	});

	test("stores a valid cache record for TypeScript parse diagnostics", () => {
		const fixture = new CliCacheE2eFixture("ai-code-guard-source-parse-cache-");
		const fixture_root = fixture.root();
		const scenario = new CliCacheCommandScenario(fixture);
		let cache_record_valid = false;
		try {
			fixture.write_source("broken.ts", "export const value = ;\n");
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
