import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptNodeVerificationRequestPool } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/type_script_node_verification_request_pool";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("TypeScriptNodeVerificationRequestPool", () => {
	test("reuses the nested request slot for a later nested node", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const context = new ASTVerifierTestContext({
			source_file: ts.createSourceFile("pool.ts", "", ts.ScriptTarget.Latest),
			project_names: [EMPTY_PROJECT_NAMES],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		const root_node = ts.factory.createIdentifier("root");
		const child_node = ts.factory.createIdentifier("child");
		const next_child = ts.factory.createIdentifier("nextChild");
		const pool = new TypeScriptNodeVerificationRequestPool(root_node, context);
		const root_request = pool.begin(root_node, context);
		const nested_request = pool.begin(child_node, context);
		pool.finish();
		const reused_request = pool.begin(next_child, context);

		expect({
			distinct_from_root: root_request !== nested_request,
			reused: reused_request === nested_request,
			node: reused_request.node,
		}).toEqual({ distinct_from_root: true, reused: true, node: next_child });
	});

	test("reuses the root request after nested verification finishes", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const context = new ASTVerifierTestContext({
			source_file: ts.createSourceFile("pool.ts", "", ts.ScriptTarget.Latest),
			project_names: [EMPTY_PROJECT_NAMES],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		const first_node = ts.factory.createIdentifier("first");
		const next_node = ts.factory.createIdentifier("next");
		const pool = new TypeScriptNodeVerificationRequestPool(first_node, context);
		const root_request = pool.begin(first_node, context);
		pool.begin(ts.factory.createIdentifier("nested"), context);
		for (let depth = 0; depth < 2; depth++) {
			pool.finish();
		}
		const reused_request = pool.begin(next_node, context);

		expect({ reused: root_request === reused_request, node: reused_request.node }).toEqual({
			reused: true,
			node: next_node,
		});
	});
});
