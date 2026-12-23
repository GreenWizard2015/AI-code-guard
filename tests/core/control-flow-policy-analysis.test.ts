import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { CONDITIONAL_BLOCK_FILES, FORWARDING_FILES } from "tests/core/constants/ast_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("conditional execution and forwarding analysis", () => {
	test("distinguishes primitive operators and enforces explicit conditional blocks", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				"primitive-conditions.ts": [
					'const text = "a" || "b";',
					"const number = 1 && 2;",
					"const object = left && right;",
				].join("\n"),
				"typed-conditions.ts": [
					"interface Metadata { externalId?: string; }",
					"declare const metadata: Metadata;",
					'const first = metadata.externalId ?? "fallback";',
					'const left: string | undefined = "left";',
					'const right: string | undefined = "right";',
					"const second = left ?? right;",
					"declare const object: Record<string, string>;",
					"const invalid = object ?? metadata;",
				].join("\n"),
				...CONDITIONAL_BLOCK_FILES,
				"else-without-braces.ts": "if (ready) { submit(); } else recover();",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect(
			violations.some(
				(item) =>
					item.message() === "TypeScript if and else branches must use braces" &&
					item.file() === "else-without-braces.ts" &&
					item.line() === 1,
			),
		).toBe(true);
		expect({
			conditional_execution: violations.filter((item) => item.rule_id() === "conditional-execution").length,
			typescript_braces: messages.filter((message) => message === "TypeScript if and else branches must use braces")
				.length,
			python_elif: messages.filter((message) => message === "avoid Python elif branches").length,
		}).toEqual({ conditional_execution: 0, typescript_braces: 3, python_elif: 1 });
	});

	test("detects forwarding callables through direct, wrapped, awaited, and spread calls", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			{
				...FORWARDING_FILES,
				"parenthesized-proxy.ts": [
					"declare const service: { run(value: string): string };",
					"function forward(value: string): string {",
					"  return (service.run)(value);",
					"}",
					"function forward_call(value: string): string {",
					"  return (service.run(value));",
					"}",
				].join("\n"),
				"awaited-proxy.ts": [
					"async function forward(value: string): Promise<string> {",
					"  return await handle(value);",
					"}",
				].join("\n"),
				"spread-proxy.ts": [
					"declare const service: { run(value: string): string };",
					"function forward(value: string): string {",
					"  return service.run(...[value]);",
					"}",
				].join("\n"),
				"polling-state.ts": [
					"class PollingState {",
					"\tprivate readonly available: boolean;",
					"\tpublic present(): boolean { return this.available; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const proxy_violations = violations.filter((item) => item.rule_id() === "proxy-callable");
		const proxy_location_counts = new Map<string, number>();
		for (const violation of proxy_violations) {
			const location = `${violation.file()}:${violation.line()}`;
			proxy_location_counts.set(location, (proxy_location_counts.get(location) ?? 0) + 1);
		}
		expect({
			locations: proxy_location_counts,
			property_accessors: proxy_violations.some((item) => item.file() === "polling-state.ts"),
		}).toEqual({
			locations: new Map(
				Object.entries({
					"awaited-proxy.ts:1": 1,
					"parenthesized-proxy.ts:2": 1,
					"parenthesized-proxy.ts:5": 1,
					"proxy.py:11": 1,
					"proxy.py:2": 1,
					"proxy.py:5": 1,
					"proxy.py:8": 1,
					"proxy.ts:12": 1,
					"proxy.ts:16": 1,
					"proxy.ts:19": 1,
					"proxy.ts:22": 1,
					"proxy.ts:25": 1,
					"proxy.ts:6": 1,
					"proxy.ts:9": 1,
					"spread-proxy.ts:2": 1,
				}),
			),
			property_accessors: false,
		});
	});
});
