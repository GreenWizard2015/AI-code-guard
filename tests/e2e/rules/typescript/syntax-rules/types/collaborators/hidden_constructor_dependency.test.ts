import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { ConstructorScopeDeclarationIndex } from "src/rules/typescript/syntax-rules/types/collaborators/constructor_scope_declaration_index";
import { HiddenConstructorDependency } from "src/rules/typescript/syntax-rules/types/collaborators/hidden_constructor_dependency";
import { TypeScriptProjectClassBindings } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_project_class_bindings";
import { ZeroArgumentConstructorScopeBindings } from "src/rules/typescript/syntax-rules/types/collaborators/zero_argument_constructor_scope_bindings";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("zero-argument project object in constructor", () => {
	test("activates for a TypeScript source file", async () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const binding_adapters = {
			callables: ast_adapters.declarations.callables,
			members: ast_adapters.declarations.members,
			named_declarations: ast_adapters.declarations.named,
			expression_shape: ast_adapters.expressions.shape,
			module_bindings: ast_adapters.module_analysis.module_bindings,
		};
		const scope_declarations = new ConstructorScopeDeclarationIndex(ast_adapters);
		const scope_bindings = new ZeroArgumentConstructorScopeBindings(scope_declarations, binding_adapters);
		const project_classes = new TypeScriptProjectClassBindings(scope_bindings, ast_adapters);
		const rule = new HiddenConstructorDependency(project_classes, ast_adapters);
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.ts");
		await writeFile(source_path, "class Scheduler {}", "utf8");
		const source = await readFile(source_path, "utf8");
		const active = rule.active_for(source);
		await rm(directory, { recursive: true, force: true });
		expect(active).toBe(true);
	});

	test("reports a local TypeScript project object created without arguments", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.ts");
		await writeFile(
			source_path,
			[
				"class Clock { public now(): number { return 1; } }",
				"class Scheduler {",
				"  private readonly clock: Clock;",
				"  public constructor() { const later = () => new Clock(); this.clock = new Clock(); }",
				"  public schedule(): number { return this.clock.now(); }",
				"}",
			].join("\n"),
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{ "scheduler.ts": source },
		);
		await rm(directory, { recursive: true, force: true });
		expect(
			violations
				.filter((item) => item.rule_id() === "hidden-constructor-dependency")
				.map((item) => item.line()),
		).toEqual([4]);
	});

	test("reports an imported TypeScript project class but accepts argumentful creation", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.ts");
		await writeFile(
			source_path,
			'import { Clock } from "./clock"; class Scheduler { public constructor() { this.clock = new Clock(); } }',
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const scheduler_source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(scheduler_source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{
				"clock.ts": "export class Clock { public now(): number { return 1; } }",
				"scheduler.ts": scheduler_source,
				"namespace_scheduler.ts": [
					'import * as Clocks from "./clock";',
					"class Scheduler {",
					"  private readonly clock: Clocks.Clock;",
					"  public constructor() { this.clock = new Clocks.Clock(); }",
					"  public schedule(): number { return this.clock.now(); }",
					"}",
				].join("\n"),
				"configured.ts": [
					"class Clock {",
					"  public constructor(private readonly offset: number) {}",
					"  public now(): number { return this.offset; }",
					"}",
					"class Scheduler {",
					"  private readonly clock: Clock;",
					"  public constructor() { this.clock = new Clock(1); }",
					"  public schedule(): number { return this.clock.now(); }",
					"}",
				].join("\n"),
			},
		);
		await rm(directory, { recursive: true, force: true });
		expect(violations.filter((item) => item.rule_id() === "hidden-constructor-dependency")).toHaveLength(
			2,
		);
	});

	test("ignores shadowed names and classes outside the constructor scope", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "shadowed_class.ts");
		await writeFile(
			source_path,
			"class Clock {} class Scheduler { public constructor(Clock: new () => object) { new Clock(); } }",
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const shadowed_source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(shadowed_source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{
				"clock.ts": "export class Clock {}",
				"shadowed_class.ts": shadowed_source,
				"shadowed_import.ts": [
					'import { Clock as ClockMaker } from "./clock";',
					"type ClockFactory = new () => object;",
					"class Scheduler {",
					"  public constructor(ClockMaker: ClockFactory) { new ClockMaker(); }",
					"}",
				].join("\n"),
				"unrelated_class.ts": [
					"declare const Clock: new () => object;",
					"function local_scope() { class Clock {} }",
					"class Scheduler { public constructor() { new Clock(); } }",
				].join("\n"),
				"nested_class_initializer.ts": [
					"class Clock {}",
					"class Scheduler {",
					"  public constructor() {",
					"    class LocalHolder { private readonly clock = new Clock(); }",
					"  }",
					"}",
				].join("\n"),
			},
		);
		await rm(directory, { recursive: true, force: true });
		expect(violations.filter((item) => item.rule_id() === "hidden-constructor-dependency")).toHaveLength(
			0,
		);
	});

	test("reports a local Python project object created without arguments", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.py");
		await writeFile(
			source_path,
			[
				"class Clock:",
				"    def now(self) -> int: return 1",
				"class Scheduler:",
				"    def __init__(self) -> None:",
				"        def later() -> Clock: return Clock()",
				"        self._clock = Clock()",
				"    def schedule(self) -> int: return self._clock.now()",
				"class EmptyCollections:",
				"    def __init__(self) -> None:",
				"        self._items = list()",
				"        self._mapping = dict()",
				"    def size(self) -> int: return len(self._items) + len(self._mapping)",
				"",
			].join("\n"),
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const scheduler_source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(scheduler_source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{ "scheduler.py": scheduler_source },
		);
		await rm(directory, { recursive: true, force: true });
		expect(
			violations
				.filter((item) => item.rule_id() === "hidden-constructor-dependency")
				.map((item) => item.line()),
		).toEqual([6]);
	});

	test("ignores Python shadows, deferred bodies and constructor metadata", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.py");
		await writeFile(
			source_path,
			"from clock import Clock as ClockMaker\nclass Scheduler:\n    def __init__(self, Clock, ClockMaker, clock=ClockMaker()):\n        self.clock = Clock()\n",
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const scheduler_source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(scheduler_source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{
				"clock.py": "class Clock: pass",
				"scheduler.py": scheduler_source,
			},
		);
		await rm(directory, { recursive: true, force: true });
		expect(violations.filter((item) => item.rule_id() === "hidden-constructor-dependency")).toHaveLength(
			0,
		);
	});

	test("reports a project class imported into a Python constructor", async () => {
		const directory = await mkdtemp(join(tmpdir(), "project-object-rule-"));
		const source_path = join(directory, "scheduler.py");
		await writeFile(
			source_path,
			"from clock import Clock\nclass Scheduler:\n    def __init__(self):\n        self.clock = Clock()\n",
			"utf8",
		);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const scheduler_source = await readFile(source_path, "utf8");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const constructor_rule = new HiddenConstructorDependency(
			{ project_class: () => false },
			ast_adapters,
		);
		const rule_is_active = constructor_rule.active_for(scheduler_source);
		expect(rule_is_active).toBe(true);
		const violations = fixture.collect_fixture_violations_with(
			fixture.lint_configuration(),
			{
				"clock.py": ["class Clock:", "    def now(self) -> int: return 1"].join("\n"),
				"scheduler.py": scheduler_source,
			},
		);
		await rm(directory, { recursive: true, force: true });
		expect(violations.filter((item) => item.rule_id() === "hidden-constructor-dependency")).toHaveLength(
			1,
		);
	});
});
