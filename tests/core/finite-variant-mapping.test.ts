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

describe("finite variant mapping", () => {
	test("reports a TypeScript enum fallback that collapses unhandled source variants", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"enum Source { Ready, Failed, Pending }",
					"enum Target { Available, Error, Waiting }",
					"function convert(value: Source): Target {",
					"  switch (value) {",
					"    case Source.Ready: return Target.Available;",
					"    default: return Target.Error;",
					"  }",
					"}",
					"function convert_all(value: Source): Target {",
					"  switch (value.kind) {",
					'    case "ready": return { state: "available", value: value.value };',
					'    case "failed": return { state: "rejected", reason: value.reason };',
					'    case "pending": return { state: "waiting" };',
					'    default: throw new Error("unknown state");',
					"  }",
					"}",
					"function convert_without_explicit_cases(value: Source): Target {",
					"  switch (value.kind) {",
					'    default: return { state: "rejected", reason: "unknown" };',
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("accepts a TypeScript mapping with an explicit case for every source variant", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"enum Source { Ready, Failed, Pending }",
					"enum Target { Available, Error, Waiting }",
					"function convert(value: Source): Target {",
					"  switch (value) {",
					"    case Source.Ready: return Target.Available;",
					"    case Source.Failed: return Target.Error;",
					"    case Source.Pending: return Target.Waiting;",
					"  }",
					'  throw new Error("unsupported");',
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("accepts a TypeScript fallback that preserves the original enum value", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"enum Source { Ready, Failed, Pending }",
					"function preserve(value: Source): Source {",
					"  switch (value) {",
					"    case Source.Ready: return Source.Ready;",
					"    default: return value;",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("accepts a TypeScript fallback that rejects unmapped enum values", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"enum Source { Ready, Failed, Pending }",
					"enum Target { Available, Error, Waiting }",
					"function convert(value: Source): Target {",
					"  switch (value) {",
					"    case Source.Ready: return Target.Available;",
					"    default: throw new Error(String(value));",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("does not infer finite variants from an ordinary string parameter", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"function convert(value: string): string {",
					'  switch (value) { case "ready": return "available"; default: return "unavailable"; }',
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(0);
	});

	test("reports a TypeScript literal-union mapping with a lossy fallback", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					'type Source = "ready" | "failed" | "pending";',
					'type Target = "available" | "error" | "waiting";',
					"function convert(value: Source): Target {",
					"  switch (value) {",
					'    case "ready": return "available";',
					'    default: return "error";',
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("reports lossy mappings between statically declared discriminated unions", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					'type Ready = { kind: "ready"; value: string };',
					'type Failed = { kind: "failed"; reason: string };',
					'type Pending = { kind: "pending"; };',
					"type Source = Ready | Failed | Pending;",
					'type Available = { state: "available"; value: string };',
					'type Rejected = { state: "rejected"; reason: string };',
					'type Waiting = { state: "waiting"; };',
					"type Target = Available | Rejected | Waiting;",
					"function convert(value: Source): Target {",
					"  switch (value.kind) {",
					'    case "ready": return { state: "available", value: value.value };',
					'    default: return { state: "rejected", reason: "unknown" };',
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("resolves discriminated unions when branch declarations follow the union", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"functions.ts": [
					"type Source = Ready | Failed;",
					"type Target = Available | Rejected;",
					'type Ready = { kind: "ready" };',
					'type Failed = { kind: "failed" };',
					'type Available = { state: "available" };',
					'type Rejected = { state: "rejected" };',
					"function convert(value: Source): Target {",
					"  switch (value.kind) {",
					'    case "ready": return { state: "available" };',
					'    default: return { state: "rejected" };',
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});

	test("resolves imported TypeScript enums when checking variant coverage", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"src/states.ts": "export enum SourceState { Ready, Failed }\nexport enum TargetState { Available, Error }",
				"functions.ts": [
					'import { SourceState, TargetState } from "src/states";',
					"function convert(value: SourceState): TargetState {",
					"  switch (value) {",
					"    case SourceState.Ready: return TargetState.Available;",
					"    default: return TargetState.Error;",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(violations.filter((item) => item.rule_id() === "finite-variant-mapping-is-incomplete")).toHaveLength(1);
	});
});
