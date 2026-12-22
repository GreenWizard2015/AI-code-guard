import { describe, expect, test } from "@jest/globals";
import { PUBLIC_FIELD_KIND } from "src/constants";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceReferenceIndex } from "src/core/source_reference_index";
import type { UnusedSymbolDefinition } from "src/core/unused_symbol_types";
import { UnusedSymbolAliasIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_alias_index";
import { UnusedSymbolPropertyUsageIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_property_usage_index";
import { UnusedSymbolReceiver } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_receiver";
import { UnusedSymbolReferenceIndex } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_reference_index";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { UnusedSymbolReferenceScenario } from "tests/linting/orchestration/runtime/global-analysis/unused-symbol-reference-scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { UnusedSymbolPropertyUsageScenario } from "tests/rules/typescript/syntax-rules/ast/verifier/project-rules/unused_symbol_rules/indexes/unused_symbol_property_usage_scenario";

describe("unused symbol property usage index", () => {
	test("leaves many same-name class fields unused", () => {
		const reference_scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const scenario = new UnusedSymbolPropertyUsageScenario(reference_scenario, ast_adapters, ast_file_fixture);
		const property_index: UnusedSymbolPropertyUsageIndex = scenario.property_index();
		const unused_results = scenario.class_fields().map((definition) => !property_index.usage_present(definition));

		expect(unused_results.every(Boolean)).toBe(true);
	});

	test("scans a shared contract-field bucket once", () => {
		const reference_scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const scenario = new UnusedSymbolPropertyUsageScenario(reference_scenario, ast_adapters, ast_file_fixture);
		const property_index: UnusedSymbolPropertyUsageIndex = scenario.property_index();
		for (const definition of scenario.class_fields()) {
			property_index.usage_present(definition);
		}
		const contract_owner_scans = scenario.contract_owner_scans();

		expect(contract_owner_scans).toBe(1);
	});

	test("keeps a used contract field from producing an unused class-field result", () => {
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const usage_node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const usage_store = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set(),
				definitions_by_file: new Map(),
				import_cache: new Map<string, ReadonlySet<string>>(),
			},
			operations: {
				references: new SourceReferenceIndex<string>(),
				node_dispatcher: usage_node_dispatcher,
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
		usage_store.record_field_usage({
			owner: { file: "/project/contract.ts", owner: "Contract" },
			name: "id",
		});
		const property_node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const property_index = new UnusedSymbolPropertyUsageIndex(
			usage_store,
			{
				property_usage_owners: () => [],
				contract_fields: () => [{ file: "/project/contract.ts", owner: "Contract" }],
			},
			property_node_dispatcher,
			expression_adapters,
		);
		const definition: UnusedSymbolDefinition = {
			file: "/project/implementation.ts",
			line: 2,
			name: "id",
			kind: PUBLIC_FIELD_KIND,
			owner: "Implementation",
			owner_kind: "class",
			contract_names: ["Contract"],
		};

		expect(property_index.usage_present(definition)).toBe(true);
	});

	test("keeps symbol file and name components distinct", () => {
		const separator = "\u0000";
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const usage_store = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set(),
				definitions_by_file: new Map(),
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
		const first = { file: "/project/a", name: `b${separator}c` };
		const second = { file: `/project/a${separator}b`, name: "c" };
		usage_store.record_symbol_usage(first);

		expect({
			first: usage_store.symbol_usage_present(first),
			second: usage_store.symbol_usage_present(second),
		}).toEqual({ first: true, second: false });
	});

	test("keeps field file, owner, and name components distinct", () => {
		const separator = "\u0000";
		const scenario = new UnusedSymbolReferenceScenario(new SourceFileMapCache());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const expression_adapters = ast_adapters.expressions;
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_constructor = ast_file_fixture.registry_factory();
		const node_dispatcher = new registry_constructor<LintSourceRecordData>();
		const usage_store = new UnusedSymbolReferenceIndex({
			source: {
				scanner: scenario.imported_source_scanner(),
				available_files: new Set(),
				definitions_by_file: new Map(),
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
		const first = {
			owner: { file: "/project/a", owner: `b${separator}c` },
			name: "d",
		};
		const second = {
			owner: { file: "/project/a", owner: "b" },
			name: `c${separator}d`,
		};
		usage_store.record_field_usage(first);

		expect({ first: usage_store.field_usage_present(first), second: usage_store.field_usage_present(second) }).toEqual({
			first: true,
			second: false,
		});
	});
});
