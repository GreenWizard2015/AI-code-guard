import { describe, expect, test } from "@jest/globals";
import type { StringSetMap } from "src/analysis_types";
import { TypeScriptTypedCallableBindings } from "src/parser/typescript-aliases/callables/type_script_typed_callable_bindings";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptTypedCallableBindingsScenario } from "tests/parser/typescript-aliases/callables/type_script_typed_callable_bindings_scenario";

describe("typed callable bindings", () => {
	test("collects inherited callable members from interfaces", () => {
		const scenario = new TypeScriptTypedCallableBindingsScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const dependencies = ast_adapter_factory.dependencies();
		const source = scenario.source_file(
			"bindings.ts",
			"interface BaseContract { run(): void; } interface DerivedContract extends BaseContract { read(): string; }",
		);
		const interfaces: StringSetMap = new Map();
		const bindings = new TypeScriptTypedCallableBindings(
			new Map(),
			interfaces,
			scenario.declaration_callable_type_properties(),
			{
				expressions: dependencies.expressions,
				declarations: dependencies.declarations,
				type_nodes: dependencies.module_analysis.type_nodes,
			},
		);
		for (const declaration of source.statements) {
			bindings.declaration(declaration);
		}

		expect(interfaces.get("DerivedContract")).toEqual(new Set(["run", "read"]));
	});

	test("collects inherited callable members from classes", () => {
		const scenario = new TypeScriptTypedCallableBindingsScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const dependencies = ast_adapter_factory.dependencies();
		const source = scenario.source_file(
			"bindings.ts",
			"class BaseService { save(): void {} } class DerivedService extends BaseService { load(): void {} }",
		);
		const interfaces: StringSetMap = new Map();
		const bindings = new TypeScriptTypedCallableBindings(
			new Map(),
			interfaces,
			scenario.declaration_callable_type_properties(),
			{
				expressions: dependencies.expressions,
				declarations: dependencies.declarations,
				type_nodes: dependencies.module_analysis.type_nodes,
			},
		);
		for (const declaration of source.statements) {
			bindings.declaration(declaration);
		}

		expect(interfaces.get("DerivedService")).toEqual(new Set(["save", "load"]));
	});

	test("registers typed variables with inline callable properties", () => {
		const scenario = new TypeScriptTypedCallableBindingsScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const dependencies = ast_adapter_factory.dependencies();
		const source = scenario.source_file("variable-bindings.ts", "const service: { run(): void } = value;");
		const objects: StringSetMap = new Map();
		const bindings = new TypeScriptTypedCallableBindings(
			objects,
			new Map(),
			scenario.variable_callable_type_properties(),
			{
				expressions: dependencies.expressions,
				declarations: dependencies.declarations,
				type_nodes: dependencies.module_analysis.type_nodes,
			},
		);
		for (const variable of scenario.variable_declarations(source)) {
			bindings.variable(variable);
		}

		expect(objects.get("service")).toEqual(new Set(["run"]));
	});

	test("registers callable properties through intersection aliases", () => {
		const scenario = new TypeScriptTypedCallableBindingsScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const dependencies = ast_adapter_factory.dependencies();
		const source = scenario.source_file(
			"intersection-bindings.ts",
			[
				"interface Reader { read(): string; shared(): void; }",
				"interface Writer { write(value: string): void; shared(): void; }",
				"type Combined = Reader & Writer;",
				"const combined: Combined = value;",
			].join("\n"),
		);
		const interfaces: StringSetMap = new Map();
		const objects: StringSetMap = new Map();
		const bindings = new TypeScriptTypedCallableBindings(
			objects,
			interfaces,
			scenario.variable_callable_type_properties(),
			{
				expressions: dependencies.expressions,
				declarations: dependencies.declarations,
				type_nodes: dependencies.module_analysis.type_nodes,
			},
		);
		for (const declaration of source.statements) {
			bindings.declaration(declaration);
		}
		for (const variable of scenario.variable_declarations(source)) {
			bindings.variable(variable);
		}

		const combined = interfaces.get("Combined") ?? new Set<string>();
		const combined_object = objects.get("combined") ?? new Set<string>();
		expect({
			combined: {
				read: combined.has("read"),
				write: combined.has("write"),
				shared: combined.has("shared"),
				size: combined.size,
			},
			combined_object: {
				read: combined_object.has("read"),
				write: combined_object.has("write"),
				shared: combined_object.has("shared"),
				size: combined_object.size,
			},
		}).toEqual({
			combined: { read: true, write: true, shared: true, size: 3 },
			combined_object: { read: true, write: true, shared: true, size: 3 },
		});
	});

	test("registers common callable properties through union aliases", () => {
		const scenario = new TypeScriptTypedCallableBindingsScenario();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const dependencies = ast_adapter_factory.dependencies();
		const source = scenario.source_file(
			"union-bindings.ts",
			[
				"interface Reader { read(): string; shared(): void; }",
				"interface Writer { write(value: string): void; shared(): void; }",
				"type Choice = Reader | Writer;",
				"const choice: Choice = value;",
			].join("\n"),
		);
		const interfaces: StringSetMap = new Map();
		const objects: StringSetMap = new Map();
		const bindings = new TypeScriptTypedCallableBindings(
			objects,
			interfaces,
			scenario.variable_callable_type_properties(),
			{
				expressions: dependencies.expressions,
				declarations: dependencies.declarations,
				type_nodes: dependencies.module_analysis.type_nodes,
			},
		);
		for (const declaration of source.statements) {
			bindings.declaration(declaration);
		}
		for (const variable of scenario.variable_declarations(source)) {
			bindings.variable(variable);
		}

		const choice = interfaces.get("Choice") ?? new Set<string>();
		const choice_object = objects.get("choice") ?? new Set<string>();
		expect({
			interface_properties: { shared: choice.has("shared"), size: choice.size },
			variable_properties: { shared: choice_object.has("shared"), size: choice_object.size },
		}).toEqual({
			interface_properties: { shared: true, size: 1 },
			variable_properties: { shared: true, size: 1 },
		});
	});
});
