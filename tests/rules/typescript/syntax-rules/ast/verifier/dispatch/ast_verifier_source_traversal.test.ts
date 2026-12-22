import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStateRules } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_state_rules";
import { ASTVerifier } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/ast_verifier";
import { TypeScriptFileNamespaceRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_namespace_rules";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe(`${ASTVerifier.name} source traversal`, () => {
	test("collects namespace declarations during source traversal", () => {
		const source_text = "namespace Scope {}\nif (true) {}";
		const source_file = ts.createSourceFile("source-root.ts", source_text, ts.ScriptTarget.Latest, true);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const array_state_rules = new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters);
		const registry = new ASTVerifierRegistry(
			array_state_rules,
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.register(new TypeScriptFileNamespaceRules(ast_adapters.typescript), [ts.SyntaxKind.ModuleDeclaration]);
		const verifier = registry.build(source_text);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});

		verifier.verify_source_file({
			source_root: scenario.state().source.source_file,
			context: scenario,
			stage_timer: scenario.state().analysis.stage_timer,
		});

		expect(scenario.violations().map((violation) => [violation.rule_id(), violation.line()])).toEqual([
			["typescript-namespace-file", 2],
		]);
	});

	test("dispatches registered child kinds below unmatched ancestors and visits siblings", () => {
		const source_text = [
			"if (true) {",
			"  class First {",
			"    public values: string[] = [];",
			"  }",
			"  class Second {",
			"    public values: string[] = [];",
			"  }",
			"}",
		].join("\n");
		const source_file = ts.createSourceFile("registered-children.ts", source_text, ts.ScriptTarget.Latest, true);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const array_state_rules = new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters);
		const registry = new ASTVerifierRegistry(
			array_state_rules,
			ast_file_fixture.registry_factory(),
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.register(new TypeScriptStateRules(ast_adapters), [ts.SyntaxKind.PropertyDeclaration]);
		const verifier = registry.build(source_text);
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});

		verifier.verify_source_file({
			source_root: scenario.state().source.source_file,
			context: scenario,
			stage_timer: scenario.state().analysis.stage_timer,
		});

		const dispatch_results = scenario
			.violations()
			.map((violation) => `${violation.rule_id()}:${violation.line()}`)
			.sort();
		expect(dispatch_results).toEqual(["public-state-exposure:3", "public-state-exposure:6"].sort());
	});
});
