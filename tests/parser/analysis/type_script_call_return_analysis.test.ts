import { describe, expect, test } from "@jest/globals";
import { TypeScriptCallReturnAnalysis } from "src/parser/type_script_call_return_analysis";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("TypeScript call return analysis cache", () => {
	test("reuses the resolved owner for the same type node", () => {
		const source_file = ts.createSourceFile(
			"calls.ts",
			"function load(): Widget { return new Widget(); }",
			ts.ScriptTarget.Latest,
			true,
		);
		const declaration = source_file.statements.find(ts.isFunctionDeclaration);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const analysis = new TypeScriptCallReturnAnalysis(ast_adapters);
		let first_owner = "missing";
		let second_owner = "missing";
		if (declaration !== undefined) {
			const type_node = declaration.type;
			if (type_node !== undefined) {
				first_owner = analysis.reference_owner(type_node);
				second_owner = analysis.reference_owner(type_node);
			}
		}
		expect({ first_owner, second_owner }).toEqual({ first_owner: "Widget", second_owner: "Widget" });
	});

	test("returns an empty owner for repeated queries of an anonymous result", () => {
		const source_file = ts.createSourceFile("calls.ts", "function run(): void {}", ts.ScriptTarget.Latest, true);
		const declaration = source_file.statements.find(ts.isFunctionDeclaration);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const analysis = new TypeScriptCallReturnAnalysis(ast_adapters);
		let first_owner = "missing";
		let second_owner = "missing";
		if (declaration !== undefined) {
			const type_node = declaration.type;
			if (type_node !== undefined) {
				first_owner = analysis.reference_owner(type_node);
				second_owner = analysis.reference_owner(type_node);
			}
		}
		expect({ first_owner, second_owner }).toEqual({ first_owner: "", second_owner: "" });
	});
});
