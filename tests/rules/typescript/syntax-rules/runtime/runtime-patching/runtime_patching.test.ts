import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { RuntimePatching } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patching";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { RuntimePatchingTestSource } from "tests/rules/typescript/syntax-rules/runtime/runtime-patching/runtime-patching-test-source";
import { TestModuleResolver } from "tests/rules/typescript/syntax-rules/test-module-resolver";
import ts from "typescript";

describe("runtime patching policy", () => {
	test("detects framework and callable replacements", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const direct_source = new RuntimePatchingTestSource('jest.spyOn(gateway, "send");');
		const direct = direct_source.analyzed_node();
		const aliased_source = new RuntimePatchingTestSource('const patch = jest.spyOn; patch(gateway, "send");');
		const aliased = aliased_source.analyzed_node();
		const forward_alias_source = new RuntimePatchingTestSource(
			'const patch = chained_patch; const chained_patch = patch_alias; const patch_alias = jest.spyOn; patch(gateway, "send");',
		);
		const forward_alias = forward_alias_source.analyzed_node();
		const assigned_source = new RuntimePatchingTestSource('gateway.send = () => "patched";');
		const assigned = assigned_source.analyzed_node();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const outcomes = [
			rule.patch_node(direct),
			rule.patch_node(aliased),
			rule.patch_node(forward_alias),
			rule.patch_node(assigned),
		];

		expect(outcomes).toHaveLength(4);
		expect(outcomes.every(Boolean)).toBe(true);
	});

	test("detects callable and data property descriptor replacement", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const callable_source = new RuntimePatchingTestSource(
			'Object.defineProperty(gateway, "send", { value: () => "patched" });',
		);
		const callable = callable_source.analyzed_node();
		const data_source = new RuntimePatchingTestSource('Object.defineProperty(gateway, "status", { value: "fake" });');
		const data = data_source.analyzed_node();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const outcomes = [rule.patch_node(callable), rule.patch_node(data)];

		expect(outcomes).toEqual([true, true]);
	});

	test.each([
		{ key_form: "quoted", descriptor: '{ "value": () => "patched" }' },
		{ key_form: "computed", descriptor: '{ ["value"]: () => "patched" }' },
	])("detects descriptor value patches with $key_form keys", ({ descriptor }) => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source = new RuntimePatchingTestSource(`Object.defineProperty(gateway, "send", ${descriptor});`);
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(source.analyzed_node())).toBe(true);
	});

	test("does not treat unrelated computed descriptor keys as patch operations", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source = new RuntimePatchingTestSource('Object.defineProperty(gateway, "send", { ["enumerable"]: true });');
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(source.analyzed_node())).toBe(false);
	});

	test("does not treat dynamic descriptor keys as patch operations", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source = new RuntimePatchingTestSource(
			'Object.defineProperty(gateway, "send", { [descriptor_key]: () => "patched" });',
		);
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(source.analyzed_node())).toBe(false);
	});

	test("detects reflective and bulk replacement", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const reflected_data_source = new RuntimePatchingTestSource('Reflect.set(gateway, "status", "fake");');
		const reflected_data = reflected_data_source.analyzed_node();
		const bulk_data_source = new RuntimePatchingTestSource('Object.assign(gateway, { status: "fake" });');
		const bulk_data = bulk_data_source.analyzed_node();
		const reflected_callable_source = new RuntimePatchingTestSource('Reflect.set(gateway, "send", () => "patched");');
		const reflected_callable = reflected_callable_source.analyzed_node();
		const bulk_callable_source = new RuntimePatchingTestSource('Object.assign(gateway, { send: () => "patched" });');
		const bulk_callable = bulk_callable_source.analyzed_node();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const outcomes = [
			rule.patch_node(reflected_data),
			rule.patch_node(bulk_data),
			rule.patch_node(reflected_callable),
			rule.patch_node(bulk_callable),
		];

		expect(outcomes).toHaveLength(4);
		expect(outcomes.every(Boolean)).toBe(true);
	});

	test("allows real dependency implementations and state initialization", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ordinary_source = new RuntimePatchingTestSource('gateway.status = "ready";');
		const ordinary = ordinary_source.analyzed_node();
		const protocol_source = new RuntimePatchingTestSource(
			"class MemoryService implements ServiceContract { send(): string { return 'fake'; } }",
		);
		const protocol = protocol_source.analyzed_node();
		const callback_source = new RuntimePatchingTestSource(
			"class Service { private readonly callback: () => string; public constructor() { this.callback = () => 'ready'; } }",
		);
		const callback = callback_source.analyzed_node();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const outcomes = [rule.patch_node(ordinary), rule.patch_node(protocol), rule.patch_node(callback)];

		expect(outcomes).toHaveLength(3);
		expect(outcomes.every((outcome) => !outcome)).toBe(true);
	});

	test.each([
		{
			import_form: "named imports",
			code: "import { Service } from 'features/latest_service'; class FakeService extends Service { override send(): string { return 'fake'; } }",
		},
		{
			import_form: "aliased named imports",
			code: "import { Service as BaseService } from 'features/latest_service'; class FakeService extends BaseService { override send(): string { return 'fake'; } }",
		},
		{
			import_form: "default imports",
			code: "import Service from 'features/latest_service'; class FakeService extends Service { override send(): string { return 'fake'; } }",
		},
		{
			import_form: "namespace imports",
			code: "import * as Services from 'features/latest_service'; class FakeService extends Services.Service { override send(): string { return 'fake'; } }",
		},
	])("detects imported class overrides through $import_form", ({ code }) => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file_map_cache = new SourceFileMapCache();
		const test_source = new RuntimePatchingTestSource(code);
		const source_file = ts.createSourceFile("/project/service.ts", "export class Service {}", ts.ScriptTarget.Latest);
		const project_sources = new Map([[source_file.fileName, source_file]]);
		const module_resolver = new TestModuleResolver("runtime-patching");
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const detected = rule.patch_test_node(
			test_source.analyzed_node(),
			module_resolver,
			source_file_map_cache.for_map(project_sources),
		);

		expect(detected).toBe(true);
	});

	test("does not treat an external imported class as a project override", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file_map_cache = new SourceFileMapCache();
		const test_source = new RuntimePatchingTestSource(
			"import { Service } from 'external-package'; class FakeService extends Service { override send(): string { return 'fake'; } }",
		);
		const source_file = ts.createSourceFile("/project/service.ts", "export class Service {}", ts.ScriptTarget.Latest);
		const project_sources = new Map([[source_file.fileName, source_file]]);
		const module_resolver = new TestModuleResolver("runtime-patching");
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);
		const detected = rule.patch_test_node(
			test_source.analyzed_node(),
			module_resolver,
			source_file_map_cache.for_map(project_sources),
		);

		expect(detected).toBe(false);
	});
});
