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

describe("AST verifier path matching", () => {
	test("matches a node through the registered predicate path", () => {
		const source_file = ts.createSourceFile(
			"direct-path-match.ts",
			"class Worker { run() { if (inside) {} } }",
			ts.ScriptTarget.Latest,
			true,
		);
		let target: ts.IfStatement | undefined;
		/** Responsibilities: _if-statement node collection_. **/
		const if_statement_collection = (node: ts.Node): void => {
			if (target === undefined && ts.isIfStatement(node)) {
				target = node;
			}
			node.forEachChild(if_statement_collection);
		};
		source_file.forEachChild(if_statement_collection);
		const path = new ASTVerifierPath(
			[
				new ASTNodeKindPredicate(ts.SyntaxKind.MethodDeclaration, ASTAncestorRelation.Parent),
				new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor),
			],
			new ASTVerifierTestRule(/inside/),
		);

		let matches_target = false;
		if (target !== undefined) {
			matches_target = path.matches_node(target);
		}
		expect(matches_target).toBe(true);
	});

	test("matches a registered predicate path through any depth inside a method", () => {
		const source_file = ts.createSourceFile(
			"nested-method-condition.ts",
			"if (outside) {} class Worker { run() { while (ready) { if (inside) {} } } }",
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
		const rule = new ASTVerifierTestRule(/inside/);
		registry.register_path(rule, [method, condition]);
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

	test("direct-parent paths reject nodes with an intervening ancestor", () => {
		const source_file = ts.createSourceFile(
			"direct-and-nested-condition-paths.ts",
			"while (ready) { if (inside) {} } if (outside) {}",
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
		const loop = new ASTNodeKindPredicate(ts.SyntaxKind.WhileStatement, ASTAncestorRelation.Parent);
		const condition = new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.Parent);
		const rule = new ASTVerifierTestRule(/inside/);
		registry.register_path(rule, [loop, condition]);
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

	test("any-ancestor paths match nodes through an intervening ancestor", () => {
		const source_file = ts.createSourceFile(
			"direct-and-nested-condition-paths.ts",
			"while (ready) { if (inside) {} } if (outside) {}",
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
		const loop = new ASTNodeKindPredicate(ts.SyntaxKind.WhileStatement, ASTAncestorRelation.Parent);
		const condition = new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor);
		const rule = new ASTVerifierTestRule(/inside/);
		registry.register_path(rule, [loop, condition]);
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

	test("matches an inner node only when both enclosing node kinds are present", () => {
		const source_file = ts.createSourceFile(
			"multi-container-path.ts",
			"class Worker { run() { while (ready) { if (target) {} } } } class Other { run() { if (target) {} } }",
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
		const loop = new ASTNodeKindPredicate(ts.SyntaxKind.WhileStatement, ASTAncestorRelation.AnyAncestor);
		const condition = new ASTNodeKindPredicate(ts.SyntaxKind.IfStatement, ASTAncestorRelation.AnyAncestor);
		const rule = new ASTVerifierTestRule(/target/);
		registry.register_path(rule, [method, loop, condition]);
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
});
