import { describe, expect, test } from "@jest/globals";
import { TypeScriptConstructorDependencies } from "src/linting/composition/type_script_constructor_dependencies";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("constructor dependency traversal", () => {
	test("collects nested constructions without duplicating child subtrees", () => {
		const source = ts.createSourceFile(
			"composition.ts",
			"const value = make(new Outer(new Inner()));",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const collector = new TypeScriptConstructorDependencies(new Set(["Outer", "Inner"]), ast_adapters);
		const first = collector.collect_new_expressions(source);
		const second = collector.collect_new_expressions(source);

		expect({ first, same_result_cache: second === first }).toEqual({
			first: ["Outer", "Inner"],
			same_result_cache: true,
		});
	});

	test("preserves construction order and repeated dependencies", () => {
		const source = ts.createSourceFile(
			"composition.ts",
			"const first = new Service(); const second = new Service();",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const collector = new TypeScriptConstructorDependencies(new Set(["Service"]), ast_adapters);

		expect(collector.collect_new_expressions(source)).toEqual(["Service", "Service"]);
	});

	test("reuses one collector across classes without carrying field types forward", () => {
		const source = ts.createSourceFile(
			"composition.ts",
			"class First { dependency: Service; constructor() { this.dependency = new Service(); } } " +
				"class Second { dependency: Other; constructor() { this.dependency = new Other(); } }",
			ts.ScriptTarget.Latest,
			true,
		);
		const classes = source.statements.filter(ts.isClassDeclaration);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const collector = new TypeScriptConstructorDependencies(new Set(["Service", "Other"]), ast_adapters);

		expect(classes.map((item) => collector.constructor_dependencies(item))).toEqual([["Service"], ["Other"]]);
	});

	test("resolves constructed dependencies through local variables before field assignments", () => {
		const source = ts.createSourceFile(
			"composition.ts",
			"class Owner { service: Service; constructor() { const created = new Service(); " +
				"const service = created; this.service = service; } }",
			ts.ScriptTarget.Latest,
			true,
		);
		const owner = source.statements.find(ts.isClassDeclaration);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const collector = new TypeScriptConstructorDependencies(new Set(["Service"]), ast_adapters);
		let dependencies: string[] = [];
		if (owner !== undefined) {
			dependencies = collector.constructor_dependencies(owner);
		}

		expect({ owner_found: owner !== undefined, dependencies }).toEqual({
			owner_found: true,
			dependencies: ["Service"],
		});
	});
});
