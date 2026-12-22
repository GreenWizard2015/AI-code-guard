import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { RULE_IDS } from "src/linting/constants";
import { CodingRuleSourceServicesCache } from "src/linting/orchestration/runtime/file_linting/coding_rule_source_services_cache";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { GETATTR, SETATTR } from "src/parser/internals/constants";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("ast verifier registry", () => {
	test("builds the runtime verifier through cached source services", () => {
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
		const verifier_name = first_services.node_rules.build("const value = 1;").name();

		expect({
			reuses_source_services: repeated_services === first_services,
			verifier_name,
		}).toEqual({ reuses_source_services: true, verifier_name: "ast-verifier" });
	});

	test("continues traversal without calling fallback for an unregistered leaf", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile("unregistered-leaf.ts", "1", ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const verifier = registry.build(source_file.text);

		expect(verifier.verifiers(ts.factory.createNumericLiteral("1"))).toEqual([]);
	});

	test("shares a source-scope index across node-rule groups", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const text =
			'const object_api = Object; const reflect_api = Reflect; const read = getattr; const write = setattr; object_api.setPrototypeOf(target, Object.prototype); reflect_api.setPrototypeOf(target, Object.prototype); read(target, "field"); write(target, "field", value);';
		const source_file = ts.createSourceFile("shared-rule-index.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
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
		scenario.append_tree(registry.build(source_file.text));
		const rules = new Set(scenario.rule_ids());

		expect([rules.has(GETATTR), rules.has(SETATTR)]).toEqual([true, true]);
	});

	test("returns applicable verifiers for every matching node kind", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const text =
			"const marker = 1; const checked = value === undefined; const property = value?.field; const element = value?.[key]; const plain = value.field; run.bind(owner);";
		const source_file = ts.createSourceFile("node-verifier-kinds.ts", text, ts.ScriptTarget.Latest, true);
		const traversal = new TypeScriptAstTraversal(source_file, ast_adapter_factory.dependencies().typescript);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const node_rules = registry.build(source_file.text);
		const matched_kinds = new Set<ts.SyntaxKind>();
		let call_verifier_count = 0;
		traversal.visit(({ node }) => {
			const selected = node_rules.verifiers(node);
			if (selected.length > 0) {
				matched_kinds.add(node.kind);
			}
			if (node.kind === ts.SyntaxKind.CallExpression) {
				call_verifier_count = selected.length;
			}
		});
		const unsorted_kinds = Array.from(matched_kinds).filter((kind) =>
			[
				ts.SyntaxKind.BinaryExpression,
				ts.SyntaxKind.ElementAccessExpression,
				ts.SyntaxKind.PropertyAccessExpression,
			].includes(kind),
		);
		const kinds = new Set(unsorted_kinds);

		expect({
			kinds: {
				binary_expression: kinds.has(ts.SyntaxKind.BinaryExpression),
				element_access_expression: kinds.has(ts.SyntaxKind.ElementAccessExpression),
				property_access_expression: kinds.has(ts.SyntaxKind.PropertyAccessExpression),
			},
			call_verifier_count,
			verifier_name: node_rules.name(),
		}).toEqual({
			kinds: { binary_expression: true, element_access_expression: true, property_access_expression: true },
			call_verifier_count: 7,
			verifier_name: "ast-verifier",
		});
	});

	test("skips unmatched leaf nodes during traversal", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile("unmatched-leaf.ts", "const marker = 1;", ts.ScriptTarget.Latest, true);
		const traversal = new TypeScriptAstTraversal(source_file, ast_adapter_factory.dependencies().typescript);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
			ast_adapter_factory.dependencies(),
			new NodePathAdapter(),
		);
		registry.initialize();
		const node_rules = registry.build(source_file.text);
		let numeric_literal_verifier_count = 0;
		traversal.visit(({ node }) => {
			if (node.kind === ts.SyntaxKind.NumericLiteral) {
				numeric_literal_verifier_count = node_rules.verifiers(node).length;
			}
		});

		expect(numeric_literal_verifier_count).toBe(0);
	});

	test("reports an active type-guard rule on real source", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"type-guard.ts",
			"function is_text(value: string | number): value is string { return typeof value === 'string'; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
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
		scenario.append_tree(registry.build(source_file.text));

		expect(scenario.rule_ids()).toContain(RULE_IDS.typescript_type_guard);
	});

	test("reports bind calls on real source", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const source_file = ts.createSourceFile(
			"bind-call.ts",
			"const callback = service.run.bind(service); const legacy = Function.prototype.bind.call(service.run, service);",
			ts.ScriptTarget.Latest,
			true,
		);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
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
		scenario.append_tree(registry.build(source_file.text));

		expect(scenario.rule_ids().filter((rule_id) => rule_id === RULE_IDS.typescript_bind)).toEqual([
			RULE_IDS.typescript_bind,
			RULE_IDS.typescript_bind,
		]);
	});

	test("reports each same-line import issue once for every source occurrence", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const text = 'import "./first"; import "./second";';
		const source_file = ts.createSourceFile("same-line-imports.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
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

		expect(scenario.rule_ids().filter((rule_id) => rule_id === "relative-import")).toHaveLength(2);
	});

	test("dispatches inline types, type operations, and dictionary returns", () => {
		const fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const text = [
			"type RecordContract = { find(): string };",
			"type RecordAlias = RecordContract;",
			"type CallableStatusReader = (status_id: string) => { state: string; revision: number };",
			"type AuditHeaderTable = { [header_name in string]: string };",
			"type HeaderKey = string;",
			"type AliasedHeaderTable = { [header_name in HeaderKey]: string };",
			"type RecordHeaderTable = Record<string, string>;",
			"type FiniteHeaderTable = { [header_name in 'accept' | 'content-type']: string };",
			"type Selected = Pick<Account, 'id'>;",
			"function update(value: { id: string }): void {}",
			"function load(): RecordAlias { throw new Error(); }",
			"function get_value(): string { const value = 'ok'; return value; }",
			"function choose(value: string): void { if (value === 'a') { return; } else if (value === 'a') { return; } }",
		].join("\n");
		const source_file = ts.createSourceFile("registered-type-rules.ts", text, ts.ScriptTarget.Latest, true);
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapter_factory.dependencies()),
			fixture.registry_factory(),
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
		const rule_ids = scenario.rule_ids();

		expect({
			inline_object: rule_ids.filter((rule_id) => rule_id === "typescript-inline-object-type").length,
			type_operation: rule_ids.includes("typescript-type-operation"),
			dictionary_return: rule_ids.includes("typescript-dictionary-return"),
			index_signatures: rule_ids.filter((rule_id) => rule_id === "typescript-index-signature").length,
			pointless_assignment: rule_ids.includes(RULE_IDS.pointless_assignment),
			repeated_branch: rule_ids.includes("branch-duplication"),
		}).toEqual({
			inline_object: 2,
			type_operation: true,
			dictionary_return: true,
			index_signatures: 3,
			pointless_assignment: true,
			repeated_branch: true,
		});
	});
});
