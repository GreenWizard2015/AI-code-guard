import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { TypeScriptScannerProjectNames } from "src/linting/orchestration/runtime/typescript/type_script_scanner_project_names";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ModuleNamespaceDependencyFixture } from "tests/core/linting/file_linting/module_namespace_dependency_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectNameMembershipProbe } from "tests/linting/orchestration/runtime/project-name-membership-probe";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("module namespace project names", () => {
	test("collects project import names with one path and binding lookup per import", () => {
		const fixture_builder = new ModuleNamespaceDependencyFixture(
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const text = [
			'import DefaultItem, { Internal as Alias } from "./internal";',
			'import { Vendor as External } from "vendor";',
			'import * as Models from "./models";',
			'import * as ExternalNamespace from "external";',
			"class Child extends Models.Base {}",
		].join("\n");
		const fixture = fixture_builder.create(text);
		const project_names = new ProjectNameMembershipProbe(
			{ contains: (name: string) => fixture.initial_names.has(name) },
			[],
		);
		const normalized_ast = fixture.ast_file.normalized();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scanner = new TypeScriptScannerProjectNames(
			fixture.options,
			fixture.ast_file,
			normalized_ast,
			project_names,
			ast_adapters,
		);
		scanner.collect();
		const import_results = {
			default_import: scanner.contains("DefaultItem"),
			aliased_import: scanner.contains("Alias"),
			base_project_name: scanner.contains("Existing"),
			namespace_base: scanner.contains("Models.Base"),
			external_import: scanner.contains("External"),
		};
		const resolver_results = {
			module_paths: fixture.calls.module_paths.length,
			resolved_bindings: fixture.calls.resolved_bindings.length,
		};
		expect({ import_results, resolver_results }).toEqual({
			import_results: {
				default_import: true,
				aliased_import: true,
				base_project_name: true,
				namespace_base: true,
				external_import: false,
			},
			resolver_results: { module_paths: 4, resolved_bindings: 4 },
		});
	});

	test.each([0, 1, 2, 3, 4, 5, 6, 7])("project-name views ask only membership for file %i", (index) => {
		const fixture_builder = new ModuleNamespaceDependencyFixture(
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const fixture = fixture_builder.create(`class File${index} {}`);
		const membership_queries: string[] = [];
		const shared_names = new Set(["Existing", "External", "ExternalNamespace"]);
		const shared_inventory = new ProjectNameMembershipProbe(
			{ contains: (name: string) => shared_names.has(name) },
			membership_queries,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const normalized_ast = fixture.ast_file.normalized();
		const scanner = new TypeScriptScannerProjectNames(
			fixture.options,
			fixture.ast_file,
			normalized_ast,
			shared_inventory,
			ast_adapters,
		);
		scanner.collect();
		expect(scanner.contains("Existing")).toBe(true);
		expect(membership_queries).toEqual(["Existing"]);
	});

	test("classifies a namespace imported base as a project name", () => {
		const fixture_builder = new ModuleNamespaceDependencyFixture(
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const fixture = fixture_builder.create('import * as Models from "./models";\nclass Child extends Models.Base {}');
		const shared_inventory = new ProjectNameMembershipProbe(
			{ contains: (name: string) => fixture.initial_names.has(name) },
			[],
		);
		const normalized_ast = fixture.ast_file.normalized();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scanner = new TypeScriptScannerProjectNames(
			fixture.options,
			fixture.ast_file,
			normalized_ast,
			shared_inventory,
			ast_adapters,
		);
		scanner.collect();
		const ast_model = new AstModel("typescript");
		ast_model.mark_external_bases(normalized_ast.source.classes, scanner);
		expect(scanner.contains("Models.Base")).toBe(true);
		expect(normalized_ast.source.classes.map((class_node) => class_node.classification.extends_external_class)).toEqual(
			[false],
		);
	});

	test("classifies an external imported base as external", () => {
		const fixture_builder = new ModuleNamespaceDependencyFixture(
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const fixture = fixture_builder.create(
			'import { Vendor as External } from "vendor";\nclass Child extends External {}',
		);
		const shared_inventory = new ProjectNameMembershipProbe(
			{ contains: (name: string) => fixture.initial_names.has(name) },
			[],
		);
		const normalized_ast = fixture.ast_file.normalized();
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scanner = new TypeScriptScannerProjectNames(
			fixture.options,
			fixture.ast_file,
			normalized_ast,
			shared_inventory,
			ast_adapters,
		);
		scanner.collect();
		const classes = normalized_ast.source.classes;
		const ast_model = new AstModel("typescript");
		ast_model.mark_external_bases(classes, scanner);
		expect(scanner.contains("External")).toBe(false);
		expect(classes.map((class_node) => class_node.classification.extends_external_class)).toEqual([true]);
	});
});
