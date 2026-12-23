import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeFileIO } from "src/io/node_file_io";
import { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("ProjectAnalysisIdentity", () => {
	test("uses the explicitly supplied installation root for analyzer identity", () => {
		const project_root_url = new URL("../..", import.meta.url);
		const expected_installation_root = fileURLToPath(project_root_url);
		const file_io = new NodeFileIO(process.cwd());
		const installation_identity = new ProjectAnalysisIdentity(
			file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			expected_installation_root,
		);
		const alternate_identity = new ProjectAnalysisIdentity(
			file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			resolve(expected_installation_root, "alternate-root"),
		);

		expect(installation_identity.analyzer()).not.toBe(alternate_identity.analyzer());
	});

	test("keeps analyzer identity stable", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-stable-analyzer",
		);
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);

		expect(identity.analyzer()).toBe(identity.analyzer());
	});

	test("keeps source identity independent of record order and sensitive to content", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const file_io = new NodeFileIO(process.cwd());
		const identity = new ProjectAnalysisIdentity(file_io, new NodeCryptoAdapter(), new NodePathAdapter(), PROJECT_ROOT);

		const records = fixture._project_source.with_in_memory_project(
			{ "src/first.ts": "export const first = 1;", "src/second.ts": "export const second = 2;" },
			({ context }) => context.files(),
			new Map(),
		);
		const reversed_records = [...records];
		reversed_records.reverse();
		const changed_records = records.map((record) => ({ ...record, text: `${record.text} changed` }));
		const original_identity = identity.context(records);

		expect({
			ordered: original_identity,
			reversed: identity.context(reversed_records),
		}).toEqual({ ordered: original_identity, reversed: original_identity });
		expect(identity.context(changed_records)).not.toBe(original_identity);
	});

	test("invalidates source identity when analyzer implementation changes", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const analyzer_fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"analysis-identity-analyzer-change",
		);
		const records = fixture._project_source.with_in_memory_project(
			{ "src/entry.ts": "export const value = 1;" },
			({ context }) => context.files(),
			new Map(),
		);
		const identity = new ProjectAnalysisIdentity(
			analyzer_fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			analyzer_fixture._analyzer_root,
		);
		const before = identity.context(records);
		analyzer_fixture.write(join(analyzer_fixture._analyzer_root, "src/new-rule.ts"), "export const rule = 1;\n");
		const updated_identity = new ProjectAnalysisIdentity(
			analyzer_fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			analyzer_fixture._analyzer_root,
		);

		expect(updated_identity.context(records)).not.toBe(before);
	});

	test("uses packaged runtime files instead of project source files for analyzer identity", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"analysis-identity-packaged-runtime",
		);
		fixture.write(join(fixture._analyzer_root, "dist/cli.mjs"), "export const runtime = 1;\n");
		fixture.write(join(fixture._analyzer_root, "dist/typescript_file_worker_entry.mjs"), "export const worker = 1;\n");
		fixture.write(join(fixture._analyzer_root, "src/feature.ts"), "export const feature = 1;\n");
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const before = identity.analyzer();
		fixture.write(join(fixture._analyzer_root, "src/feature.ts"), "export const feature = 2;\n");
		const source_changed = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const after_source_change = source_changed.analyzer();
		fixture.write(join(fixture._analyzer_root, "dist/cli.mjs"), "export const runtime = 2;\n");
		const runtime_changed = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);

		expect({
			project_source_change: after_source_change === before,
			runtime_change: runtime_changed.analyzer() !== before,
		}).toEqual({ project_source_change: true, runtime_change: true });
	});

	test("ignores generated Python bytecode in analyzer identity", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"analysis-identity-bytecode",
		);
		const before_identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const before = before_identity.analyzer();
		fixture.write(join(fixture._analyzer_root, "src/python-bridge/__pycache__/worker.cpython-311.pyc"), "bytecode\n");
		const after_identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const after = after_identity.analyzer();

		expect(after).toBe(before);
	});

	test("includes new project directories in the directory identity", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-directory-identity",
		);
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const before = identity.directory_context(fixture._root);
		fixture._file_io.create_directory(fixture.path("src/nested"));

		expect(identity.directory_context(fixture._root)).not.toBe(before);
	});

	test("ignores generated directories in the directory identity", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-ignore-directory-identity",
		);
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		fixture.write("node_modules/package.json", "{}\n");
		const before = identity.directory_context(fixture._root);
		fixture._file_io.create_directory(fixture.path("node_modules/generated"));

		expect(identity.directory_context(fixture._root)).toBe(before);
	});

	test("reuses analyzer identity within one analysis session", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-analyzer-session",
		);
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const previous = identity.analyzer();
		fixture.write(join(fixture._analyzer_root, "src/rules.ts"), "export const version = 2;\n");

		expect(identity.analyzer()).toBe(previous);
	});

	test("keeps analyzer identity independent from the target project path", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-target-root",
		);
		const identity_for_first_project = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const identity_for_second_project = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);

		expect(identity_for_second_project.analyzer()).toBe(identity_for_first_project.analyzer());
	});

	test("keeps selected, ignored, and entry-file set boundaries in selection identity", () => {
		const fixture = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"ast-cache-selection-boundaries",
		);
		const identity = new ProjectAnalysisIdentity(
			fixture._file_io,
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			fixture._analyzer_root,
		);
		const first = identity.selection(
			new Set(["/project/a.ts"]),
			new Set(["/project/b.ts", "/project/c.ts"]),
			new Set(["/project/d.ts"]),
		);
		const second = identity.selection(
			new Set(["/project/a.ts"]),
			new Set(["/project/b.ts"]),
			new Set(["/project/c.ts", "/project/d.ts"]),
		);

		expect(first).not.toBe(second);
	});
});
