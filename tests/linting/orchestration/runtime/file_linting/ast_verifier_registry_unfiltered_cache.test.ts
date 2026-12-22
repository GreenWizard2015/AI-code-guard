import { describe, expect, test } from "@jest/globals";
import { ASTAncestorRelation } from "src/ast_verifier_protocols";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleSourceServicesCache } from "src/linting/orchestration/runtime/file_linting/coding_rule_source_services_cache";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { ASTNodeKindPredicate } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/ast_node_kind_predicate";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import { ASTVerifierTestRule } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_rule";
import ts from "typescript";

describe("AST verifier registry unfiltered cache", () => {
	test("reuses runtime verifier services for a source resolver", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const services_cache = new CodingRuleSourceServicesCache({
			project_root: ".",
			filesystem_fallback: false,
			source_io: new SourceText(),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			registry_constructor: fixture.registry_factory(),
			typescript_ast_adapters: ast_adapters,
			path_adapter: new NodePathAdapter(),
		});
		const map_cache = new SourceFileMapCache();
		const source_resolver = map_cache.for_map(new Map());
		const first_services = services_cache.for_resolver(source_resolver);
		const repeated_services = services_cache.for_resolver(source_resolver);

		expect(repeated_services).toBe(first_services);
	});

	test("keeps unfiltered dispatch separate from filtered dispatch", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		registry.register(new ASTVerifierTestRule(/marker/u), [ts.SyntaxKind.Identifier]);
		const filtered = registry.build("const item = 1;");
		const unfiltered = registry.unfiltered_verifier();

		expect(unfiltered).not.toBe(filtered);
	});

	test("reuses an unfiltered verifier across source inputs", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const first = registry.unfiltered_verifier();
		const repeated = registry.unfiltered_verifier();

		expect(repeated).toBe(first);
	});

	test("dispatches inactive rules when filtering is disabled", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const activation_rule = new ASTVerifierTestRule(/marker/u);
		registry.register(activation_rule, [ts.SyntaxKind.Identifier]);
		const source_file = ts.createSourceFile("unfiltered.ts", "const item = 1;", ts.ScriptTarget.Latest, true);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapter_factory.dependencies(),
		});
		scenario.append_tree(registry.unfiltered_verifier());

		expect(activation_rule.match_count()).toBeGreaterThan(0);
	});

	test.each(["rule", "path"])("invalidates unfiltered dispatch after %s registration", (registration) => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const activation_rule = new ASTVerifierTestRule(/marker/u);
		if (registration === "path") {
			registry.register(activation_rule, [ts.SyntaxKind.Identifier]);
		}
		const before = registry.unfiltered_verifier();
		if (registration === "rule") {
			registry.register(activation_rule, [ts.SyntaxKind.Identifier]);
		} else {
			registry.register_path(activation_rule, [
				new ASTNodeKindPredicate(ts.SyntaxKind.Identifier, ASTAncestorRelation.Parent),
			]);
		}
		const after = registry.unfiltered_verifier();

		expect(after).not.toBe(before);
	});

	test("invalidates unfiltered dispatch after initialization", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const before = registry.unfiltered_verifier();
		registry.initialize();
		const after = registry.unfiltered_verifier();

		expect(after).not.toBe(before);
	});
});
