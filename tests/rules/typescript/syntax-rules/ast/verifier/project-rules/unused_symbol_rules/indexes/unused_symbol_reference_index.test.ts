import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import { UnusedSymbolAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_alias_index";
import { UnusedSymbolReceiver } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_receiver";
import { UnusedSymbolReferenceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_reference_index";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ImportedSourceScanner } from "tests/bridge/ts/core/unused_symbol_import_scanner_fixture";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { UnusedSymbolReferenceScenario } from "tests/linting/orchestration/runtime/global-analysis/unused-symbol-reference-scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { UnusedSymbolSharedImportScenario } from "tests/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_shared_import_scenario";
import { TypeScriptReexportTestFixture } from "tests/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/reexports/type_script_reexport_test_fixture";

describe("unused symbol reference index", () => {
	test("keeps an unrelated definition unused", () => {
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const consumer = scenario.consumer_source();
		const source = {
			...consumer,
			normalized_ast: {
				...consumer.normalized_ast,
				references: {
					...consumer.normalized_ast.references,
					reference_aliases: [{ name: "local_target", target: "Target" }],
					symbol_references: [{ name: "unrelated", line: 0 }],
				},
			},
		};
		const definition = {
			file: "dependency.py",
			line: 1,
			name: "Target",
			kind: "type" as const,
			owner: "module" as const,
			owner_kind: "module" as const,
			contract_names: [],
		};
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const index = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set(["consumer.py", "dependency.py"]),
				definitions_by_file: new Map([[definition.file, [definition]]]),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					ast_adapters.expressions.shape,
					ast_adapters.declarations,
					ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters,
				declaration_adapters: ast_adapters.declarations,
				type_node_adapter: ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
		index.add_source(source);

		expect(index.usage_present(definition)).toBe(false);
	});

	test("resolves an alias to a definition in the same source", () => {
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const source = scenario.consumer_source();
		const definition = {
			file: source.relative_path,
			line: 1,
			name: "Target",
			kind: "type" as const,
			owner: "module" as const,
			owner_kind: "module" as const,
			contract_names: [],
		};
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const index = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set([source.absolute_path]),
				definitions_by_file: new Map([[source.absolute_path, [definition]]]),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					ast_adapters.expressions.shape,
					ast_adapters.declarations,
					ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters,
				declaration_adapters: ast_adapters.declarations,
				type_node_adapter: ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
		index.add_source(source);
		const used = index.usage_present(definition);

		expect(used).toBe(true);
	});

	test("preserves usage for every imported definition", () => {
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const definitions = scenario.imported_definitions();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const index = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set(["consumer.py", ...definitions.map((item) => item.file)]),
				definitions_by_file: new Map(definitions.map((item) => [item.file, [item]])),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					ast_adapters.expressions.shape,
					ast_adapters.declarations,
					ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters,
				declaration_adapters: ast_adapters.declarations,
				type_node_adapter: ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
		index.add_source(scenario.consumer_source());
		const results = definitions.map((item) => index.usage_present(item));

		expect({
			all_definitions_used: results.every(Boolean),
			definition_count: results.length,
		}).toEqual({ all_definitions_used: true, definition_count: 3 });
	});

	test("marks every shared imported definition used", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const scenario = new UnusedSymbolSharedImportScenario(
			new SourceFileMapCache(),
			ast_adapter_factory.dependencies(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const scanner = new ImportedSourceScanner([], "/project/dependency.py");
		const index: UnusedSymbolReferenceIndex = scenario.index_for(scanner);
		const results = scenario.definitions().map((definition) => index.usage_present(definition));

		expect(results).toEqual([true, true]);
	});

	test("resolves a shared import path once", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const scenario = new UnusedSymbolSharedImportScenario(
			new SourceFileMapCache(),
			ast_adapter_factory.dependencies(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const scanner = new ImportedSourceScanner([], "/project/dependency.py");
		const index: UnusedSymbolReferenceIndex = scenario.index_for(scanner);
		for (const definition of scenario.definitions()) {
			index.usage_present(definition);
		}
		const resolved_path_count = scanner.resolved_path_count();

		expect(resolved_path_count).toBe(1);
	});

	test("records a TypeScript type used through an imported barrel", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const fixture = new TypeScriptReexportTestFixture(
			new Map([
				["/project/consumer.ts\u0000./barrel", "/project/barrel.ts"],
				["/project/barrel.ts\u0000./definition", "/project/definition.ts"],
			]),
			new SourceFileMapCache(),
			ast_adapters,
		);
		const expression_adapters = ast_adapters.expressions;
		const { sources, definition, definitions_by_file } = fixture.type_usage_case();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const index = new UnusedSymbolReferenceIndex({
			source: {
				scanner: fixture,
				available_files: new Set(sources.keys()),
				definitions_by_file,
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher,
				alias_index: new UnusedSymbolAliasIndex(),
				receiver: new UnusedSymbolReceiver(
					ast_adapters.expressions.shape,
					ast_adapters.declarations,
					ast_adapters.module_analysis.type_nodes,
				),
			},
			adapters: {
				expression_adapters,
				declaration_adapters: ast_adapters.declarations,
				type_node_adapter: ast_adapters.module_analysis.type_nodes,
				module_binding_adapter: ast_adapters.module_analysis.module_bindings,
				expression_literal_adapter: expression_adapters.literals,
			},
		});
		for (const source of sources.values()) {
			index.add_source(source);
		}
		const used = index.usage_present(definition);

		expect(used).toBe(true);
	});
});
