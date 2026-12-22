import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptModuleDeclarationNaming } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/type_script_module_declaration_naming";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("TypeScript module declaration naming", () => {
	test.each([
		{
			name: "requires uppercase module constants",
			text: ["const VALID_NAME = 1;", "const invalid_name = 2;", "export const exported_name = 3;"].join("\n"),
			constant_case: 2,
			module_variable: 0,
		},
		{
			name: "forbids module variables but allows function-local state",
			text: [
				"let mutable_name = 4;",
				"export var exported_mutable_name = 5;",
				"function local_state() { const local_name = 6; return local_name; }",
			].join("\n"),
			constant_case: 0,
			module_variable: 2,
		},
	])("$name", ({ text, constant_case, module_variable }) => {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(text));
		const rule_ids = context.rule_ids();
		const naming_rule = new TypeScriptModuleDeclarationNaming(ast_adapters);
		expect({
			active: naming_rule.active_for(text),
			constant_case: rule_ids.filter((id) => id === "typescript-module-constant-case").length,
			module_variable: rule_ids.filter((id) => id === "typescript-module-variable").length,
		}).toEqual({ active: true, constant_case, module_variable });
	});

	test("allows uppercase module constants and local mutable state", () => {
		const text = [
			"export const VALID_NAME = 1;",
			"function local_state() { let local_name = 2; return local_name; }",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(text));
		const rule_ids = context.rule_ids();
		const naming_rule = new TypeScriptModuleDeclarationNaming(ast_adapters);
		const active = naming_rule.active_for(text);

		const naming_violations = rule_ids.filter(
			(id) => id === "typescript-module-constant-case" || id === "typescript-module-variable",
		);
		expect({ active, naming_violations }).toEqual({ active: true, naming_violations: [] });
	});

	test("checks destructured module constants", () => {
		const text = [
			"const SOURCE = { badValue: 1 };",
			"const { badValue } = SOURCE;",
			"const [anotherBadValue] = [badValue];",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(text));
		const rule_ids = context.rule_ids();
		const naming_rule = new TypeScriptModuleDeclarationNaming(ast_adapters);
		const active = naming_rule.active_for(text);

		const constant_case_violations = rule_ids.filter((id) => id === "typescript-module-constant-case");
		expect({ active, constant_case_count: constant_case_violations.length }).toEqual({
			active: true,
			constant_case_count: 2,
		});
	});

	test("checks variables and constants declared in nested namespaces", () => {
		const text = [
			"export namespace OrderStatus {",
			"\texport let current = 0;",
			"\texport namespace Details {",
			"\t\texport const defaultLabel = 'ready';",
			"\t\tfunction local_state() { let local_name = 1; return local_name; }",
			"\t}",
			"}",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(text));
		const rule_ids = context.rule_ids();
		const naming_rule = new TypeScriptModuleDeclarationNaming(ast_adapters);
		const active = naming_rule.active_for(text);

		expect({
			active,
			module_variables: rule_ids.filter((id) => id === "typescript-module-variable").length,
			constant_case: rule_ids.filter((id) => id === "typescript-module-constant-case").length,
		}).toEqual({ active: true, module_variables: 1, constant_case: 1 });
	});

	test("checks module using declarations", () => {
		const text = "using invalid_resource = acquire();";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		context.append_tree(registry.build(text));

		expect(context.rule_ids()).toContain("typescript-module-variable");
	});

	test("runs all registered AST rules when source filters are disabled", () => {
		const text = "using invalid_resource = acquire();";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source = ast_file_fixture.create("source.ts", text);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const context = new ASTVerifierTestContext({
			source_file: source.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});

		context.append_tree(registry.unfiltered_verifier());

		expect(context.rule_ids()).toContain("typescript-module-variable");
	});
});
