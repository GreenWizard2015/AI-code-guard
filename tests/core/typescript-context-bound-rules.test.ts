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

describe("source-bound TypeScript rules", () => {
	test("reports retry loops that continue after a failed operation", () => {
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
		const violations = fixture.collect_fixture_violations_with(configuration, {
			"retry.ts": [
				"async function retry(task: () => Promise<void>): Promise<void> {",
				"    while (true) {",
				"        try { await task(); return; }",
				"        catch (error) { continue; }",
				"    }",
				"}",
			].join("\n"),
		});

		expect(violations.filter((violation) => violation.rule_id() === "retry-without-ownership")).toHaveLength(1);
	});

	test("reports type operations applied to project declarations", () => {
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
		const violations = fixture.collect_fixture_violations_with(configuration, {
			"type-operations.ts": ["type Source = { id: string };", "type SelectedSource = Pick<Source, 'id'>;"].join("\n"),
		});

		expect(violations.filter((violation) => violation.rule_id() === "typescript-type-operation")).toHaveLength(1);
	});

	test("allows external TypeScript AST contracts and still reports project utility types", () => {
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
		const violations = fixture.collect_fixture_violations_with(configuration, {
			"typescript-adapter.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleAdapterProtocol extends Pick<typeof ts,",
				'  "isIdentifier" | "isStringLiteral" | "isSourceFile" | "isTypeNode"> {',
				"  callable_expression(node: ts.Expression): node is ts.ArrowFunction | ts.FunctionExpression;",
				"  const_identifier_alias(node: ts.VariableDeclaration): node is ts.VariableDeclaration & { initializer: ts.Identifier };",
				"}",
			].join("\n"),
			"project-types.ts": [
				"interface UserContract { id: string; }",
				"type SelectedUser = Pick<UserContract, 'id'>;",
			].join("\n"),
		});

		const external_boundary_operations = violations.filter(
			(violation) =>
				violation.file() === "typescript-adapter.ts" && violation.rule_id() === "typescript-type-operation",
		).length;
		const project_operations = violations.filter(
			(violation) => violation.file() === "project-types.ts" && violation.rule_id() === "typescript-type-operation",
		).length;
		expect({ external_boundary_operations, project_operations }).toEqual({
			external_boundary_operations: 0,
			project_operations: 1,
		});
	});
});
