import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptDeclarationRules } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/type_script_declaration_rules";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("ast verifier registry file class dispatch", () => {
	test("classifies multiline exception bases from syntax", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const exception_text = "class Reader {}\nclass LocalError\n  extends Error {}";
		const exception_file = ts.createSourceFile("multiline-exception.ts", exception_text, ts.ScriptTarget.Latest, true);
		const exception_registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		exception_registry.initialize();
		const exception_scenario = new ASTVerifierTestContext({
			source_file: exception_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		exception_scenario.append_tree(exception_registry.build(exception_text));

		expect(exception_scenario.rule_ids()).toContain("exception-grouping");
		expect(exception_scenario.rule_ids()).not.toContain("top-level-classes");
	});

	test("excludes nested classes from module totals", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const text = "class Reader {}\nfunction make() { class Nested {} }";
		const source_file = ts.createSourceFile("nested-class-total.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids()).toContain("nested-class");
		expect(scenario.rule_ids()).not.toContain("top-level-classes");
	});

	test("dispatches declaration state diagnostics through declaration nodes", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const text = [
			"interface Reader { get value(): string; }",
			"class ReaderImpl implements Reader {",
			"  readonly value: string = '';",
			"  public records: string[] = [];",
			"  get value(): string { return ''; }",
			"}",
		].join("\n");
		const source_file = ts.createSourceFile("state-diagnostics.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		const counts = new Map<string, number>();
		for (const rule_id of scenario
			.rule_ids()
			.filter((item) => item !== "file-min-size" && item !== "module-protocols-separation")) {
			counts.set(rule_id, (counts.get(rule_id) ?? 0) + 1);
		}

		expect(Object.fromEntries(counts)).toEqual({
			"class-min-size": 1,
			"contract-naming": 1,
			"typescript-contract-getter": 1,
			"typescript-explicit-visibility": 2,
			"typescript-mutable-field": 1,
			"public-field-on-contract-implementation": 2,
			"public-state-exposure": 1,
			responsibilities: 4,
			"typescript-getter": 1,
			"field-in-constructor": 1,
			"module-api-adapter-protocol": 2,
		});
	});

	test("ignores a declaration absent from the request context source index", () => {
		const context_source = ts.createSourceFile("context.ts", "type Existing = string;", ts.ScriptTarget.Latest, true);
		const request_source = ts.createSourceFile("request.ts", "class External {}", ts.ScriptTarget.Latest, true);
		const declaration = request_source.statements.find(ts.isClassDeclaration);
		const adapter_factory = new TypeScriptAstAdapters();
		const context = new ASTVerifierTestContext({
			source_file: context_source,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: adapter_factory.dependencies(),
		});
		const declaration_rules = new TypeScriptDeclarationRules(adapter_factory.dependencies().typescript);
		let declaration_verified = false;

		if (declaration !== undefined) {
			declaration_rules.verify({ node: declaration, context });
			declaration_verified = true;
		}

		expect({ declaration_verified, diagnostics: context.rule_ids() }).toEqual({
			declaration_verified: true,
			diagnostics: [],
		});
	});

	test("dispatches getter and setter diagnostics", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const text = [
			"class Accessors {",
			"  get value(): string { return ''; }",
			"  set value(value: string) {}",
			"}",
		].join("\n");
		const source_file = ts.createSourceFile("accessors.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids()).toEqual(expect.arrayContaining(["typescript-getter", "typescript-setter"]));
	});

	test("dispatches class metrics through class declaration nodes", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const text = "class SmallAdapter { public run(): void {} }";
		const source_file = ts.createSourceFile("class-metrics.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids()).toContain("class-method-min-count");
	});

	test("dispatches constructor dependency limits through class declaration nodes", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const text = [
			"class Dependency0 {} class Dependency1 {} class Dependency2 {}",
			"class Dependency3 {} class Dependency4 {} class Dependency5 {}",
			"class Owner {",
			"private readonly dependency_0: Dependency0; private readonly dependency_1: Dependency1;",
			"private readonly dependency_2: Dependency2; private readonly dependency_3: Dependency3;",
			"private readonly dependency_4: Dependency4; private readonly dependency_5: Dependency5;",
			"constructor() {",
			"this.dependency_0 = new Dependency0(); this.dependency_1 = new Dependency1();",
			"this.dependency_2 = new Dependency2(); this.dependency_3 = new Dependency3();",
			"this.dependency_4 = new Dependency4(); this.dependency_5 = new Dependency5();",
			"}",
			"}",
		].join("\n");
		const source_file = ts.createSourceFile("constructor-dependencies.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));
		expect(scenario.rule_ids()).toContain("constructor-dependency-count");
	});

	test("matches anonymous class expressions by AST position on a shared line", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const dependencies = Array.from({ length: 6 }, (_, index) => `class Dependency${index} {}`).join(" ");
		const fields = Array.from(
			{ length: 6 },
			(_, index) => `private readonly dependency_${index}: Dependency${index};`,
		).join(" ");
		const assignments = Array.from(
			{ length: 6 },
			(_, index) => `this.dependency_${index} = new Dependency${index}();`,
		).join(" ");
		const text = `${dependencies} const first = class {}; const second = class { ${fields} constructor() { ${assignments} } };`;
		const source_file = ts.createSourceFile("anonymous-class-dependencies.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids().filter((rule_id) => rule_id === "constructor-dependency-count")).toHaveLength(1);
	});

	test("matches class metrics to anonymous classes sharing a declaration line", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const methods = Array.from({ length: 28 }, (_, index) => `run_${index}(): void {}`).join("\n  ");
		const text = `const short = class {}; const long = class {\n  ${methods}\n};`;
		const source_file = ts.createSourceFile("anonymous-class-metrics.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			ast_file_fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids().filter((rule_id) => rule_id === "class-min-size")).toHaveLength(1);
	});
});
