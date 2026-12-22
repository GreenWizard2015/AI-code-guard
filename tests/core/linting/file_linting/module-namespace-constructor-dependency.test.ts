import { describe, expect, test } from "@jest/globals";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ViolationContract } from "src/reporting_protocols";
import type { SourceFileAstContract } from "src/source_protocols";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("module namespace constructor dependencies", () => {
	test("reports an imported namespace passed to a constructor", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		/** Responsibilities: _file-scoped TypeScript lint execution_. **/
		const lint_file_scope = (
			source_ast: SourceFileAstContract,
			stage_timer: LintStageTimer,
			filesystem_fallback: boolean,
		): ViolationContract[] => {
			const source_snapshot = source_ast.snapshot();
			const project_context_adapters = adapter_assembly.adapters();
			const ast_adapters = project_context_adapters.typescript_ast_adapters;
			const context = new ASTVerifierTestContext({
				source_file: source_snapshot.source_file,
				project_names: [],
				map_cache: new SourceFileMapCache(),
				stage_timer: new LintStageTimer(),
				ast_adapters,
			});
			const state = context.state();
			const rule_scope = state.project.rule_scope;
			const linter = new CodingRuleLinter({
				rule_scope,
				project_root: ".",
				source_io: new SourceText(),
				project_names: EMPTY_PROJECT_NAMES,
				map_cache: new SourceFileMapCache(),
				ast_options_factory: new TypeScriptAstFileFixture(adapter_assembly),
				syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
				duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
				property_bindings: new AstPropertyBindingIndex(ast_adapters),
				options: {
					filesystem_fallback,
					apply_source_filters: true,
					registry_constructor: TypeScriptAstNodeObserverRegistry,
					typescript_ast_adapters: ast_adapters,
					path_adapter: project_context_adapters.node_path_adapter,
				},
			});
			return linter.lint_typescript(source_ast, stage_timer);
		};

		const file = "reader.ts";
		const text = [
			'import * as platform from "node:fs";',
			"class Reader { public constructor(dependency: object) {} }",
			"new Reader(platform);",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(adapter_assembly);
		const ast_file = ast_file_fixture.create(file, text);
		const source_file = ast_file.source_file_node();
		const source_file_map_cache = new SourceFileMapCache();
		const source_ast = new SourceFileAst({
			file,
			text,
			normalized_ast: ast_file.normalized(),
			source_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(source_file, ast_file_fixture.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		const violations = lint_file_scope(source_ast, new LintStageTimer(), false);
		const reports = violations.filter((violation) => violation.rule_id() === "typescript-module-namespace-dependency");
		const report_lines = reports.map((violation) => violation.line());
		expect(report_lines).toEqual([3]);
	});

	test("reports an import-equals module passed to a constructor", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		/** Responsibilities: _file-scoped TypeScript lint execution_. **/
		const lint_file_scope = (
			source_ast: SourceFileAstContract,
			stage_timer: LintStageTimer,
			filesystem_fallback: boolean,
		): ViolationContract[] => {
			const source_snapshot = source_ast.snapshot();
			const project_context_adapters = adapter_assembly.adapters();
			const ast_adapters = project_context_adapters.typescript_ast_adapters;
			const context = new ASTVerifierTestContext({
				source_file: source_snapshot.source_file,
				project_names: [],
				map_cache: new SourceFileMapCache(),
				stage_timer: new LintStageTimer(),
				ast_adapters: ast_adapters,
			});
			const state = context.state();
			const rule_scope = state.project.rule_scope;
			const linter = new CodingRuleLinter({
				rule_scope,
				project_root: ".",
				source_io: new SourceText(),
				project_names: EMPTY_PROJECT_NAMES,
				map_cache: new SourceFileMapCache(),
				ast_options_factory: new TypeScriptAstFileFixture(adapter_assembly),
				syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
				duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
				property_bindings: new AstPropertyBindingIndex(ast_adapters),
				options: {
					filesystem_fallback,
					apply_source_filters: true,
					registry_constructor: TypeScriptAstNodeObserverRegistry,
					typescript_ast_adapters: ast_adapters,
					path_adapter: project_context_adapters.node_path_adapter,
				},
			});
			return linter.lint_typescript(source_ast, stage_timer);
		};

		const file = "reader.ts";
		const text = [
			'import platform = require("node:fs");',
			"class Reader { public constructor(dependency: object) {} }",
			"new Reader(platform);",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(adapter_assembly);
		const ast_file = ast_file_fixture.create(file, text);
		const source_file = ast_file.source_file_node();
		const source_file_map_cache = new SourceFileMapCache();
		const source_ast = new SourceFileAst({
			file,
			text,
			normalized_ast: ast_file.normalized(),
			source_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(source_file, ast_file_fixture.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		const violations = lint_file_scope(source_ast, new LintStageTimer(), false);
		const reports = violations.filter((violation) => violation.rule_id() === "typescript-module-namespace-dependency");
		const report_lines = reports.map((violation) => violation.line());
		expect(report_lines).toEqual([3]);
	});
});
