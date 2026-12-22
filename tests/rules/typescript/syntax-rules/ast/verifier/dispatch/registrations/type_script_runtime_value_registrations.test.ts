import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { RULE_IDS } from "src/linting/constants";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptRuntimeValueRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_runtime_value_registrations";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("TypeScript runtime value registrations", () => {
	test("reports callable objects passed to a call", () => {
		const source_file = ts.createSourceFile(
			"callable-call-argument.ts",
			"declare const receiver: { register(value: object): void }; receiver.register({ run() {} });",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).toContain(RULE_IDS.typescript_fake_object);
	});

	test("reports module-level callable objects", () => {
		const source_file = ts.createSourceFile(
			"module-callable-object.ts",
			"export const MODULE_SERVICE = { run() {} };",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).toContain(RULE_IDS.typescript_fake_object);
	});

	test("accepts callable objects returned from a factory", () => {
		const source_file = ts.createSourceFile(
			"factory-callable-object.ts",
			"function create_service() { return { run() {} }; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).not.toContain(RULE_IDS.typescript_fake_object);
	});

	test("accepts a local callable value returned through a result wrapper", () => {
		const source_file = ts.createSourceFile(
			"wrapped-factory-callable-object.ts",
			[
				"class MatchResult<T> { constructor(readonly state: { kind: string; value: T }) {} }",
				"function create_result() {",
				"const callable_value = { run() {}, reset() {} };",
				"return new MatchResult({ kind: 'matched', value: callable_value });",
				"}",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).not.toContain(RULE_IDS.typescript_fake_object);
	});

	test("reports an outer callable value when a nested return uses a shadowed name", () => {
		const source_file = ts.createSourceFile(
			"shadowed-wrapped-factory-callable-object.ts",
			[
				"class MatchResult<T> { constructor(readonly state: { kind: string; value: T }) {} }",
				"function create_result() {",
				"const callable_value = { run() {}, reset() {} };",
				"{",
				"const callable_value = 'ordinary value';",
				"return new MatchResult({ kind: 'matched', value: callable_value });",
				"}",
				"}",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).toContain(RULE_IDS.typescript_fake_object);
	});

	test("reports exported module contracts assembled from process functions", () => {
		const source_file = ts.createSourceFile(
			"process-launcher.ts",
			[
				'import { spawn, spawnSync } from "node:child_process";',
				'import type { PythonAstProcessLauncherContract } from "src/python_protocols";',
				"export const NODE_PYTHON_AST_PROCESS_LAUNCHER: PythonAstProcessLauncherContract = {",
				"\tspawn(request) { return spawn(request.command, request.arguments_list, request.options); },",
				"\tspawn_sync(request) { return spawnSync(request.command, request.arguments_list, request.options); },",
				"};",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).toContain(RULE_IDS.typescript_fake_object);
	});

	test("accepts object literals without callable members", () => {
		const source_file = ts.createSourceFile(
			"data-objects.ts",
			"const metadata = { name: 'sample', count: 2 };",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		const registrations = new TypeScriptRuntimeValueRegistrations(
			registry,
			new TypeScriptObjectAliasDeclarationIndex(adapter_factory.dependencies()),
			ast_adapters,
		);
		registrations.register();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(source_file.text));

		expect(context.rule_ids()).not.toContain(RULE_IDS.typescript_fake_object);
	});
});
