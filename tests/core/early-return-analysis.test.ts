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
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("cross-language early-return analysis", () => {
	test("finds terminal alternate branches in TypeScript and Python", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const violations = fixture.with_lint_request(
			configuration,
			{
				"simple.ts": [
					"function read(ready: boolean): string {",
					'  if (ready) { return "ready"; } else { return "waiting"; }',
					"}",
				].join("\n"),
				"simple.py": [
					"def read(ready: bool) -> str:",
					"    if ready:",
					'        return "ready"',
					"    else:",
					'        return "waiting"',
				].join("\n"),
				"nested.py": [
					"def resolve_state(outer: bool, inner: bool) -> str:",
					"    if outer:",
					"        if inner:",
					'            return "inner"',
					'        return "outer"',
					"    else:",
					'        return "fallback"',
				].join("\n"),
				"nested.ts": [
					"function resolve_state(outer: boolean, inner: boolean): string {",
					"    if (outer) {",
					"        if (inner) {",
					'            return "inner";',
					"        }",
					'        return "outer";',
					"    } else {",
					'        return "fallback";',
					"    }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const early_returns = violations.filter(
			(item) => item.message() === "prefer an early return before the alternate branch",
		);
		expect(Object.fromEntries(early_returns.map((item) => [item.file(), true]))).toEqual({
			"nested.py": true,
			"nested.ts": true,
			"simple.py": true,
			"simple.ts": true,
		});
	});

	test("recognizes terminal returns wrapped in control-flow constructs", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"alternate.ts": [
					"function read(ready: boolean): string {",
					'  if (ready) { return "ready"; } else {',
					"    log_waiting();",
					'    return "waiting";',
					"  }",
					"}",
				].join("\n"),
				"try-finally.py": [
					"def read(ready: bool) -> str:",
					"    if ready:",
					'        return "ready"',
					"    else:",
					"        try:",
					'            return "waiting"',
					"        finally:",
					"            pass",
				].join("\n"),
				"with.py": [
					"from contextlib import nullcontext",
					"def read(ready: bool) -> str:",
					"    if ready:",
					'        return "ready"',
					"    else:",
					"        with nullcontext():",
					'            return "waiting"',
				].join("\n"),
				"try-finally.ts": [
					"function read(ready: boolean): string {",
					"    if (ready) {",
					'        return "ready";',
					"    } else {",
					"        try {",
					'            return "waiting";',
					"        } finally {",
					"            cleanup();",
					"        }",
					"    }",
					"}",
				].join("\n"),
				"loop.ts": [
					"function read(ready: boolean): string {",
					"    if (ready) {",
					'        return "ready";',
					"    } else {",
					"        while (true) {",
					'            return "waiting";',
					"        }",
					"    }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const early_returns = violations.filter(
			(item) => item.message() === "prefer an early return before the alternate branch",
		);
		expect(Object.fromEntries(early_returns.map((item) => [item.file(), true]))).toEqual({
			"loop.ts": true,
			"try-finally.py": true,
			"try-finally.ts": true,
			"with.py": true,
		});
	});
});
