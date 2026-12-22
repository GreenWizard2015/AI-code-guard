import { describe, expect, test } from "@jest/globals";
import { ASTAncestorRelation } from "src/ast_verifier_protocols";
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

describe("AST verifier path dispatch", () => {
	test("runs one verifier once when multiple paths match the same node", () => {
		const source_file = ts.createSourceFile(
			"duplicate-matching-paths.ts",
			"class Worker { run() { if (target) {} } }",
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
		const rule = new ASTVerifierTestRule(/target/);
		registry.register_path(rule, [
			new ASTNodeKindPredicate(ts.SyntaxKind.MethodDeclaration, ASTAncestorRelation.Parent),
			new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor),
		]);
		registry.register_path(rule, [
			new ASTNodeKindPredicate(ts.SyntaxKind.MethodDeclaration, ASTAncestorRelation.AnyAncestor),
			new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor),
		]);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(rule.match_count()).toBe(1);
	});

	test("keeps direct-kind dispatch when the same verifier also has a nested path", () => {
		const source_file = ts.createSourceFile(
			"direct-and-nested-dispatch.ts",
			"class Worker { run() { target(); } } target();",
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
		const rule = new ASTVerifierTestRule(/target/u);
		const direct_path = new ASTVerifierPath(
			[new ASTNodeKindPredicate(ts.SyntaxKind.CallExpression, ASTAncestorRelation.AnyAncestor)],
			rule,
		);
		expect(direct_path.kind_only()).toBe(true);
		registry.register(rule, [ts.SyntaxKind.CallExpression]);
		registry.register_path(rule, [
			new ASTNodeKindPredicate(ts.SyntaxKind.MethodDeclaration, ASTAncestorRelation.Parent),
			new ASTNodeKindPredicate(ts.SyntaxKind.CallExpression, ASTAncestorRelation.AnyAncestor),
		]);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(rule.match_count()).toBe(2);
	});
});
