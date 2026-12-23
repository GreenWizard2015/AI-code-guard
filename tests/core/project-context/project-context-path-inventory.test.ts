import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import type { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextPathInventoryScenario } from "tests/core/project-context/project_context_path_inventory_scenario";
import type { ProjectContextPathInventoryScenarioDependencies } from "tests/core/project-context/types";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding lint project context path inventory", () => {
	test("freezes captured runtime module text", () => {
		const path_adapter = new NodePathAdapter();
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			path_adapter,
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const dependencies: ProjectContextPathInventoryScenarioDependencies = {
			path_adapter,
			project_context_adapters,
			file_io: new InMemoryFileIO(),
			test_fixture: new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly()),
		};
		const scenario = new ProjectContextPathInventoryScenario(dependencies);
		const context_creator: LintProjectContextCreator = scenario.context_creator();
		const context = context_creator.lint_context(scenario.context_snapshot(context_creator));
		scenario.change_runtime_module_text();
		expect(context.source_io().source_text(scenario.runtime_module_path())).toBe("export const runtime = 1;\n");
	});

	test("freezes the project path inventory", () => {
		const path_adapter = new NodePathAdapter();
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			path_adapter,
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const dependencies: ProjectContextPathInventoryScenarioDependencies = {
			path_adapter,
			project_context_adapters,
			file_io: new InMemoryFileIO(),
			test_fixture: new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly()),
		};
		const scenario = new ProjectContextPathInventoryScenario(dependencies);
		const context_creator: LintProjectContextCreator = scenario.context_creator();
		const context = context_creator.lint_context(scenario.context_snapshot(context_creator));
		scenario.add_late_file();
		expect(context.source_io().source_paths(scenario.root_path(), new Set())).toEqual([
			scenario.source_file_path(),
			scenario.runtime_module_path(),
		]);
	});
});
