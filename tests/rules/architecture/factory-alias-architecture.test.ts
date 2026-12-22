import { describe, expect, test } from "@jest/globals";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptSingletonCollector } from "src/rules/type_script_singleton_collector";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("factory alias architecture rules", () => {
	test("reports singleton factory results through array aliases", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function create_service(): Service { return new Service(); }",
				"const [make] = [create_service];",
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

	test("reports singleton factory results through aliased arrays", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function create_service(): Service { return new Service(); }",
				"const factories = [create_service];",
				"const [make] = factories;",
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

	test("reports singleton factory results through array spreads", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function create_service(): Service { return new Service(); }",
				"const factories = [...[create_service]];",
				"const [make] = factories;",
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

	test("reports singleton factory results through spread objects", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function create_service(): Service { return new Service(); }",
				"const factories = { ...{ create_service } };",
				"const { create_service: make } = factories;",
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

	test("reports singleton factory results through computed object keys", () => {
		const source_file = ts.createSourceFile(
			"factory.ts",
			[
				"class Service {}",
				"function create_service(): Service { return new Service(); }",
				"const factories = { ['create_service']: create_service };",
				"const { create_service: make } = factories;",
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
});
