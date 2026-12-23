import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceText } from "src/io/source_text";
import { CodingRuleSourceServicesCache } from "src/linting/orchestration/runtime/file_linting/coding_rule_source_services_cache";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";

describe("coding rule source-services cache", () => {
	test("reuses all analysis services for the same source resolver", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const cache = new CodingRuleSourceServicesCache({
			project_root: "/repo",
			filesystem_fallback: false,
			source_io: new SourceText(),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
			typescript_ast_adapters: ast_adapters,
			path_adapter: new NodePathAdapter(),
		});
		const resolver = source_file_map_cache.for_map(new Map());
		const first = cache.for_resolver(resolver);
		const second = cache.for_resolver(resolver);

		expect({
			reused_service_set: first === second,
			reused_module_exports: first.module_exports === second.module_exports,
			reused_source_index: first.source_index === second.source_index,
			reused_node_rules: first.node_rules === second.node_rules,
		}).toEqual({
			reused_service_set: true,
			reused_module_exports: true,
			reused_source_index: true,
			reused_node_rules: true,
		});
	});

	test("keeps analysis services separate for different source resolvers", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const cache = new CodingRuleSourceServicesCache({
			project_root: "/repo",
			filesystem_fallback: false,
			source_io: new SourceText(),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
			typescript_ast_adapters: ast_adapters,
			path_adapter: new NodePathAdapter(),
		});
		const first_resolver = source_file_map_cache.for_map(new Map());
		const second_resolver = source_file_map_cache.for_map(new Map());
		const first = cache.for_resolver(first_resolver);
		const second = cache.for_resolver(second_resolver);

		expect(first).not.toBe(second);
	});
});
