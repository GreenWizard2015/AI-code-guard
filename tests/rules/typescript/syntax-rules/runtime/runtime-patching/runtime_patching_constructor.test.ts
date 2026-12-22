import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { RuntimePatching } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patching";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { RuntimePatchingTestSource } from "tests/rules/typescript/syntax-rules/runtime/runtime-patching/runtime-patching-test-source";
import ts from "typescript";

describe("runtime patching constructor assignments", () => {
	test.each([
		{
			member_kind: "method",
			member: 'public send(): string { return "ready"; }',
		},
		{
			member_kind: "getter",
			member: 'public get send(): string { return "ready"; }',
		},
		{
			member_kind: "setter",
			member: "public set send(value: string) { void value; }",
		},
	])("recognizes a constructor assignment shadowing a $member_kind", ({ member }) => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"patch.ts",
			`class Service { ${member} public constructor() { this.send = () => "patched"; } }`,
			ts.ScriptTarget.Latest,
			true,
		);
		const test_source = new RuntimePatchingTestSource(source_file.text);
		const assignment = test_source.constructor_assignment_candidate();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(assignment)).toBe(true);
	});

	test("recognizes constructor assignments inside a class expression", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"patch.ts",
			'const Service = class { public send(): string { return "ready"; } public constructor() { this.send = () => "patched"; } };',
			ts.ScriptTarget.Latest,
			true,
		);
		const test_source = new RuntimePatchingTestSource(source_file.text);
		const assignment = test_source.constructor_assignment_candidate();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(assignment)).toBe(true);
	});

	test.each([
		{ boundary: "arrow function", callback: '() => { this.send = () => "patched"; }' },
		{ boundary: "function expression", callback: 'function () { this.send = () => "patched"; }' },
	])("recognizes constructor assignments inside a nested $boundary", ({ callback }) => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"patch.ts",
			`class Service { public send(): string { return "ready"; } public constructor() { const callback = ${callback}; } }`,
			ts.ScriptTarget.Latest,
			true,
		);
		const test_source = new RuntimePatchingTestSource(source_file.text);
		const assignment = test_source.constructor_assignment_candidate();
		const rule = new RuntimePatching(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			ast_adapter_factory.dependencies(),
		);

		expect(rule.patch_node(assignment)).toBe(true);
	});
});
