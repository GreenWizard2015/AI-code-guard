import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptSingletonCollector } from "src/rules/type_script_singleton_collector";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("factory alias architecture rules", () => {
	test("reports inline singleton factories through mixed arrays and objects", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"const factories = [{ group: { make: () => new Service() } }];",
				"const [{ group: { make } }] = factories;",
				"const service = make();",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const singleton_collector = new TypeScriptSingletonCollector(
			"factory.ts",
			source_file,
			new Set(["Service"]),
			new TypeScriptExpressionNames(),
			adapter_factory.dependencies(),
		);
		const violations = singleton_collector.collect();
	
		expect(violations.filter((item) => item.rule_id() === "singleton")).toHaveLength(1);
	});

	test("reports inline singleton factories through aliased objects in arrays", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"const group = { make: () => new Service() };",
				"const factories = [group];",
				"const [{ make }] = factories;",
				"const service = make();",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const singleton_collector = new TypeScriptSingletonCollector(
			"factory.ts",
			source_file,
			new Set(["Service"]),
			new TypeScriptExpressionNames(),
			adapter_factory.dependencies(),
		);
		const violations = singleton_collector.collect();
	
		expect(violations.filter((item) => item.rule_id() === "singleton")).toHaveLength(1);
	});

	test("reports inline singleton factories through array-object-array aliases", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"const factories = [{ group: { makers: [() => new Service()] } }];",
				"const [{ group: { makers: [make] } }] = factories;",
				"const service = make();",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const singleton_collector = new TypeScriptSingletonCollector(
			"factory.ts",
			source_file,
			new Set(["Service"]),
			new TypeScriptExpressionNames(),
			adapter_factory.dependencies(),
		);
		const violations = singleton_collector.collect();
	
		expect(violations.filter((item) => item.rule_id() === "singleton")).toHaveLength(1);
	});

	test("reports singleton factories through shorthand object properties in arrays", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function make(): Service { return new Service(); }",
				"const group = { make };",
				"const [{ make: extracted }] = [group];",
				"const service = extracted();",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const singleton_collector = new TypeScriptSingletonCollector(
			"factory.ts",
			source_file,
			new Set(["Service"]),
			new TypeScriptExpressionNames(),
			adapter_factory.dependencies(),
		);
		const violations = singleton_collector.collect();
	
		expect(violations.filter((item) => item.rule_id() === "singleton")).toHaveLength(1);
	});
});
