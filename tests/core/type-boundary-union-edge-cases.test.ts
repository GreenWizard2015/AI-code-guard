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

describe("coding-lint type boundary union edge cases", () => {
	test("reports extending interface branches and parenthesized large unions", () => {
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
				"extending-union.ts": [
					"interface ItemRecordContract { item_id: string; }",
					"interface ItemRecordWithStatusContract extends ItemRecordContract { status: string; }",
					"type ItemRecord = ItemRecordContract | ItemRecordWithStatusContract;",
				].join("\n"),
				"grouped-large-union.ts": ["type WorkerStatus = ('queued' | 'running') | ('waiting' | 'completed');"].join(
					"\n",
				),
				"grouped-small-union.ts": ["type WorkerStatus = ('queued' | 'running') | 'waiting';"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const reported_rules = violations.map((item) => `${item.file()}:${item.rule_id()}`);

		expect({
			extending_union: reported_rules.includes("extending-union.ts:typescript-union-contract-bypass"),
			large_grouped_union: reported_rules.includes("grouped-large-union.ts:large-union"),
			small_grouped_union: reported_rules.includes("grouped-small-union.ts:large-union"),
		}).toEqual({ extending_union: true, large_grouped_union: true, small_grouped_union: false });
	});

	test("limits AST exceptions to the imported TypeScript adapter boundary", () => {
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
				"interface TypeScriptTypedBindingVisitorContract<T> {",
				"  typed(name: ts.Node, type: ts.TypeNode): T;",
				"  untyped(): T;",
				"}",
				"interface TypeScriptModuleAdapterProtocol extends Pick<typeof ts,",
				'  "isIdentifier" | "isSourceFile" | "isTypeNode" | "isStringLiteral"> {',
				"  typed_binding<T>(node: ts.Node, visitor: TypeScriptTypedBindingVisitorContract<T>): T;",
				"  callable_expression(node: ts.Expression): node is ts.ArrowFunction | ts.FunctionExpression;",
				"  const_identifier_alias(node: ts.VariableDeclaration): node is ts.VariableDeclaration & { initializer: ts.Identifier };",
				"}",
			].join("\n"),
			"typescript-split-adapters.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleAdapterProtocol extends Pick<typeof ts,",
				'  "isIdentifier"> {}',
				"interface TypeScriptAstExpressionShapeAdapterProtocol {",
				"  read_node(): ts.Node | ts.TypeNode;",
				"  optional_node(): ts.Node | undefined;",
				"  select_node<T extends ts.Node>(node: ts.Node): Pick<T, 'kind'>;",
				"}",
				"type TypeScriptNodePair = ts.Node | ts.TypeNode;",
			].join("\n"),
			"typescript-approved-ast-protocol-without-marker.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleExpressionShapeAdapterProtocol {",
				"  is_node(node: ts.Node): node is ts.Node | ts.CallExpression;",
				"  project_state(): ProjectValue | AnotherProjectValue;",
				"  source_file(): Pick<ts.SourceFile, 'fileName'>;",
				"}",
				"type ProjectValue = { id: string };",
				"type AnotherProjectValue = { name: string };",
			].join("\n"),
			"typescript-protocol-lookalike.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleExpressionShapeAdapterProtocolLookalike {",
				"  read_node(): ts.Node | ts.CallExpression;",
				"}",
			].join("\n"),
			"adapter-lookalike.ts": [
				"type Left = { left: string };",
				"type Right = { right: string };",
				"interface TypeScriptModuleAdapterProtocol {",
				"  read(): Left | Right;",
				"  states(): 'queued' | 'running' | 'waiting' | 'complete';",
				"}",
			].join("\n"),
			"project-adapter.ts": [
				'import type ts from "typescript";',
				"interface ProjectAdapterProtocol {",
				"  read(): ts.Node | ts.TypeNode;",
				"  states(): 'queued' | 'running' | 'waiting' | 'complete';",
				"}",
			].join("\n"),
			"adapter-name-lookalike.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleAdapterProtocol {",
				"  read(): ts.Node | ts.TypeNode;",
				"  states(): 'queued' | 'running' | 'waiting' | 'complete';",
				"}",
			].join("\n"),
			"non-ast-approved-protocol.ts": [
				'import type ts from "typescript";',
				"interface TypeScriptModuleAdapterProtocol extends Pick<typeof ts,",
				'  "isIdentifier"> {',
				"  read(): ProjectValue | AnotherProjectValue;",
				"}",
				"type ProjectValue = { id: string };",
				"type AnotherProjectValue = { name: string };",
			].join("\n"),
			"typescript-project-result-union.ts": [
				'import type ts from "typescript";',
				"type TypeScriptTypedBinding =",
				"  | { readonly kind: 'typed'; readonly name: ts.Node; readonly type: ts.TypeNode }",
				"  | { readonly kind: 'untyped' };",
			].join("\n"),
		});
		/** Responsibilities: _fixture violation count lookup_. **/
		const findings = (file_name: string, rule_id: string): number =>
			violations.filter((violation) => violation.file() === file_name && violation.rule_id() === rule_id).length;

		expect({
			external_composite: findings("typescript-adapter.ts", "composite-state-type"),
			external_large_union: findings("typescript-adapter.ts", "large-union"),
			split_adapter_composite: findings("typescript-split-adapters.ts", "composite-state-type"),
			split_adapter_nullable: findings("typescript-split-adapters.ts", "nullable-domain-type"),
			split_adapter_type_operation: findings("typescript-split-adapters.ts", "typescript-type-operation"),
			split_adapter_large_union: findings("typescript-split-adapters.ts", "large-union"),
			unmarked_ast_composite: findings("typescript-approved-ast-protocol-without-marker.ts", "composite-state-type"),
			unmarked_ast_large_union: findings("typescript-approved-ast-protocol-without-marker.ts", "large-union"),
			unmarked_project_composite: findings(
				"typescript-approved-ast-protocol-without-marker.ts",
				"typescript-union-contract-bypass",
			),
			unmarked_ast_type_operation: findings(
				"typescript-approved-ast-protocol-without-marker.ts",
				"typescript-type-operation",
			),
			unmarked_protocol_lookalike: findings("typescript-protocol-lookalike.ts", "composite-state-type"),
			lookalike_composite: findings("adapter-lookalike.ts", "composite-state-type"),
			lookalike_large_union: findings("adapter-lookalike.ts", "large-union"),
			project_composite: findings("project-adapter.ts", "composite-state-type"),
			project_large_union: findings("project-adapter.ts", "large-union"),
			adapter_name_composite: findings("adapter-name-lookalike.ts", "composite-state-type"),
			adapter_name_large_union: findings("adapter-name-lookalike.ts", "large-union"),
			non_ast_protocol_composite: findings("non-ast-approved-protocol.ts", "composite-state-type"),
			project_result_union: findings("typescript-project-result-union.ts", "composite-state-type"),
		}).toEqual({
			external_composite: 0,
			external_large_union: 1,
			split_adapter_composite: 0,
			split_adapter_nullable: 0,
			split_adapter_type_operation: 0,
			split_adapter_large_union: 0,
			unmarked_ast_composite: 1,
			unmarked_ast_large_union: 0,
			unmarked_project_composite: 0,
			unmarked_ast_type_operation: 0,
			unmarked_protocol_lookalike: 1,
			lookalike_composite: 1,
			lookalike_large_union: 1,
			project_composite: 1,
			project_large_union: 1,
			adapter_name_composite: 0,
			adapter_name_large_union: 1,
			non_ast_protocol_composite: 1,
			project_result_union: 1,
		});
	});

	test("allows literal aliases, primitive unions, and a single literal", () => {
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
				"literal-unions.ts": ["type First = 'first' | 'second';", "type Second = First | 'third';"].join("\n"),
				"primitive-boundary.ts": "function load(value: string | number): string { return String(value); }",
				"single-literal.ts": "type Status = 'ready';",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const literal_alias_rules = new Set(
			violations.filter((item) => item.file() === "literal-unions.ts").map((item) => item.rule_id()),
		);
		expect({
			literal_aliases: {
				composite_state: literal_alias_rules.has("composite-state-type"),
				nullable_domain: literal_alias_rules.has("nullable-domain-type"),
				contract_bypass: literal_alias_rules.has("typescript-union-contract-bypass"),
			},
			primitive_union: violations
				.filter(
					(item) =>
						item.file() === "primitive-boundary.ts" &&
						["composite-state-type", "nullable-domain-type"].includes(item.rule_id()),
				)
				.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`),
			single_literal: violations
				.filter((item) => item.file() === "single-literal.ts" && item.rule_id() === "composite-state-type")
				.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`),
		}).toEqual({
			literal_aliases: { composite_state: false, nullable_domain: false, contract_bypass: false },
			primitive_union: [],
			single_literal: [],
		});
	});

	test("reports nullable and composite intersections at exact type boundaries", () => {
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
				"parenthesized-nullable.ts":
					"function load_optional(value: (string | undefined)): string { return String(value); }",
				"intersection-boundary.ts": [
					"function load_composite(",
					"  value: A & B,",
					"): A & B {",
					"  return value;",
					"}",
				].join("\n"),
				"types.ts": [
					"type UserId = { id: string };",
					"type UserName = { name: string };",
					"type Combined = UserId & UserName;",
					"type Explicit = { id: string; name: string };",
				].join("\n"),
				"types.py": [
					"from typing import Protocol",
					"class UserId: pass",
					"class UserName: pass",
					"Combined = UserId & UserName",
					"class ExplicitContract(Protocol):",
					"    id: str",
					"    name: str",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const boundary_violations = violations
			.filter((item) => ["composite-state-type", "nullable-domain-type"].includes(item.rule_id()))
			.map((item) => `${item.rule_id()}@${item.file()}:${item.line()}`)
			.sort();

		expect({
			first: boundary_violations[0],
			second: boundary_violations[1],
			third: boundary_violations[2],
			fourth: boundary_violations[3],
			fifth: boundary_violations[4],
			count: boundary_violations.length,
		}).toEqual({
			first: "composite-state-type@intersection-boundary.ts:2",
			second: "composite-state-type@intersection-boundary.ts:3",
			third: "composite-state-type@types.py:4",
			fourth: "composite-state-type@types.ts:3",
			fifth: "nullable-domain-type@parenthesized-nullable.ts:1",
			count: 5,
		});
	});

	test("follows multi-level interface extensions only when they add members", () => {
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
				"transitive-extension.ts": [
					"interface BaseRecordContract { record_id: string; }",
					"interface RecordBridgeContract extends BaseRecordContract {}",
					"interface ExtendedRecordContract extends RecordBridgeContract { status: string; }",
					"type RecordValue = BaseRecordContract | ExtendedRecordContract;",
				].join("\n"),
				"transitive-empty-extension.ts": [
					"interface BaseRecordContract { record_id: string; }",
					"interface RecordBridgeContract extends BaseRecordContract {}",
					"interface SameRecordContract extends RecordBridgeContract {}",
					"type RecordValue = BaseRecordContract | SameRecordContract;",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const bypassed_unions = violations
			.filter((item) => item.rule_id() === "typescript-union-contract-bypass")
			.map((item) => item.file())
			.sort();

		expect(bypassed_unions).toEqual(["transitive-extension.ts"]);
	});
});
