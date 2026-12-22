import { describe, expect, test } from "@jest/globals";
import { ASTAncestorRelation } from "src/ast_verifier_protocols";
import type { ASTPredicateContract, ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { ASTVerifierPath } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/ast_verifier_path";
import { ASTNodeKindPredicate } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/ast_node_kind_predicate";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import { ASTVerifierTestRule } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_rule";
import ts from "typescript";

describe("AST verifier path identity", () => {
	test("reports the terminal predicate kind", () => {
		const terminal_kind = ts.SyntaxKind.IfStatement;
		const predicate = new ASTNodeKindPredicate(terminal_kind, ASTAncestorRelation.Parent);
		const path = new ASTVerifierPath([predicate], new ASTVerifierTestRule(/condition/));

		expect(path.node_kind()).toBe(terminal_kind);
	});

	test("keeps its registered predicate path when the caller changes its array", () => {
		const predicates: ASTPredicateContract[] = [
			new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.Parent),
		];
		const path = new ASTVerifierPath(predicates, new ASTVerifierTestRule(/condition/));
		predicates.pop();
		const node = ts.factory.createIfStatement(
			ts.factory.createIdentifier("condition"),
			ts.factory.createBlock([], false),
			undefined,
		);

		expect(path.matches_node(node)).toBe(true);
	});

	test("rejects an empty path", () => {
		const rejected_rule: ASTSourceRuleContract = { active_for: () => true, verify: () => undefined };
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const source_file = ts.createSourceFile(
			"valid-after-empty-path.ts",
			"if (target) {}",
			ts.ScriptTarget.Latest,
			true,
		);
		const valid_rule = new ASTVerifierTestRule(/target/u);
		registry.register_path(valid_rule, [
			new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.Parent),
		]);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(valid_rule.match_count()).toBe(1);
		expect(() => registry.register_path(rejected_rule, [])).toThrow(
			"AST verifier paths must contain at least one predicate.",
		);
	});

	test("does not activate a path when its source filter misses", () => {
		const source_file = ts.createSourceFile(
			"excluded-method-condition.ts",
			"class Worker { run() { if (outside) {} } }",
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const method = new ASTNodeKindPredicate(ts.SyntaxKind.MethodDeclaration, ASTAncestorRelation.Parent);
		const condition = new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor);
		const rule = new ASTVerifierTestRule(/never-present/);
		registry.register_path(rule, [method, condition]);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(rule.match_count()).toBe(0);
	});
});
