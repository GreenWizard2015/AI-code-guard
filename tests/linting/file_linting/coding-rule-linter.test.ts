import { describe, expect, test } from "@jest/globals";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { TypeScriptReadyRulePrepass } from "src/core/project-context/type_script_ready_rule_prepass";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { SourceFileResolverContract } from "src/core/project-source/types";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { CodingRuleSourceServicesCache } from "src/linting/orchestration/runtime/file_linting/coding_rule_source_services_cache";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { TypeScriptReadyRuleTestFixture } from "tests/linting/file_linting/type_script_ready_rule_test_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("coding rule linter", () => {
	const source_file_map_cache = new SourceFileMapCache();
	test("reuses all analysis services for the same source resolver", () => {
		const cache = new CodingRuleSourceServicesCache("/repo", false, new SourceText());
		const resolver: SourceFileResolverContract = source_file_map_cache.for_map(new Map());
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

	test("runs standalone file diagnostics without project scope", () => {
		const text =
			"const globals = { console };\nglobals.console.log('result');\ntest('result', () => { expect(true).toBe(true); });";
		const parsed_file = new TypeScriptAstFile("tests/object-console.test.ts", text);
		const source_ast = new SourceFileAst({
			file: "tests/object-console.test.ts",
			text,
			normalized_ast: parsed_file.normalized(),
			source_file: parsed_file.source_file_node(),
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(parsed_file.source_file_node()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		const source_snapshot = source_ast.snapshot();
		const context = new ASTVerifierTestContext({ source_file: source_snapshot.source_file, project_names: [] });
		const state = context.state();
		const rule_scope = state.project.rule_scope;
		const linter = new CodingRuleLinter(rule_scope, process.cwd(), new SourceText(), EMPTY_PROJECT_NAMES);
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		expect(violations.map((item) => item.rule_id()).sort()).toEqual([
			"mixed-module",
			"module-constants-separation",
			"typescript-console-in-test",
			"typescript-jest-describe-count",
			"typescript-jest-test-in-describe",
			"typescript-module-constant-case",
		]);
	});

	test("rejects parenthesized assertions outside test callbacks", () => {
		const text =
			"expect(value);\n(expect)(value);\nconst check = expect;\ncheck(value);\ntest('result', () => { expect(true).toBe(true); });";
		const parsed_file = new TypeScriptAstFile("tests/example.test.ts", text);
		const source_ast = new SourceFileAst({
			file: "tests/example.test.ts",
			text,
			normalized_ast: parsed_file.normalized(),
			source_file: parsed_file.source_file_node(),
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(parsed_file.source_file_node()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		const source_snapshot = source_ast.snapshot();
		const context = new ASTVerifierTestContext({ source_file: source_snapshot.source_file, project_names: [] });
		const state = context.state();
		const rule_scope = state.project.rule_scope;
		const linter = new CodingRuleLinter(rule_scope, process.cwd(), new SourceText(), EMPTY_PROJECT_NAMES);
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const findings = violations
			.filter((item) => item.rule_id() === "assertion-outside-test")
			.map((item) => ({ line: item.line(), message: item.message(), rule_id: item.rule_id() }))
			.sort((left, right) => left.line - right.line);
		expect(findings).toEqual(
			[
				{ line: 1, message: "test assertions must stay inside test cases", rule_id: "assertion-outside-test" },
				{ line: 2, message: "test assertions must stay inside test cases", rule_id: "assertion-outside-test" },
				{ line: 4, message: "test assertions must stay inside test cases", rule_id: "assertion-outside-test" },
			].sort((left, right) => left.line - right.line),
		);
	});

	test("replays selected ready-rule results in source order with diagnostic identity", () => {
		const file = "src/ready_rule_fixture.ts";
		const text = [
			'const Bad_name = input["field"];',
			"class badClass { badMethod(badParameter: string) { return Object.assign({}, { bad_property: badParameter }); } }",
			"const handler = { run() {} };",
		].join("\n");
		const fixture = new TypeScriptReadyRuleTestFixture(file, text);
		const baseline = fixture.baseline();
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());
		const prepared = prepass.prepare_source(fixture.source_record());
		const replayed = fixture.lint(prepared);
		const coverage = fixture.capture_counts(prepared);

		expect({
			diagnostics: replayed,
			ordered_rule_ids: replayed.map((violation) => violation.rule_id),
			source_files: replayed.map((violation) => violation.file),
			selected_rules: [
				"typescript-literal-object-access",
				"typescript-module-constant-case",
				"typescript-object-assign",
				"typescript-fake-object",
			].every((rule_id) => replayed.some((violation) => violation.rule_id === rule_id)),
			coverage_complete:
				coverage.value.total === coverage.value.captured && coverage.naming.total === coverage.naming.captured,
		}).toEqual({
			diagnostics: baseline,
			ordered_rule_ids: baseline.map((violation) => violation.rule_id),
			source_files: replayed.map(() => file),
			selected_rules: true,
			coverage_complete: true,
		});
	});

	test("preserves empty-source activation for the ready-rule prepass", () => {
		const fixture = new TypeScriptReadyRuleTestFixture("src/empty.ts", "");
		const source = fixture.source_record();
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());

		expect(prepass.prepare_source(source)).toBe(source);
	});

	test("keeps cached diagnostics scoped to their source file", () => {
		const text = 'const Bad_name = input["field"]; const handler = { run() {} };';
		const production = new TypeScriptReadyRuleTestFixture("src/ready_rule_fixture.ts", text);
		const test_file = new TypeScriptReadyRuleTestFixture("tests/ready_rule_fixture.test.ts", text);
		const production_source = production.source_record();
		const test_source = test_file.source_record();
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());
		const prepared = prepass.prepare([production_source, test_source]);
		const prepared_production = prepared[0] ?? production_source;
		const prepared_test = prepared[1] ?? test_source;
		const production_result = production.lint(prepared_production);
		const test_result = test_file.lint(prepared_test);

		expect({
			prepared_records_present: prepared[0] !== undefined && prepared[1] !== undefined,
			production_diagnostics: production_result,
			test_diagnostics: test_result,
			production_source_identity: production_result.every(
				(violation) => violation.file === "src/ready_rule_fixture.ts",
			),
			test_source_identity: test_result.every((violation) => violation.file === "tests/ready_rule_fixture.test.ts"),
		}).toEqual({
			prepared_records_present: true,
			production_diagnostics: production.baseline(),
			test_diagnostics: test_file.baseline(),
			production_source_identity: true,
			test_source_identity: true,
		});
	});

	test("preserves test-file activation for ready rules", () => {
		const text = 'const Bad_name = input["field"]; const handler = { run() {} };';
		const production = new TypeScriptReadyRuleTestFixture("src/ready_rule_fixture.ts", text);
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());
		const production_source = production.source_record();
		const prepared = prepass.prepare_source(production_source);
		const production_result = production.lint(prepared);

		expect(production_result.some((violation) => violation.rule_id === "typescript-fake-object")).toBe(true);
	});

	test("keeps fake-object checks inactive for test files", () => {
		const text = 'const Bad_name = input["field"]; const handler = { run() {} };';
		const test_file = new TypeScriptReadyRuleTestFixture("tests/ready_rule_fixture.test.ts", text);
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());
		const test_source = test_file.source_record();
		const prepared = prepass.prepare_source(test_source);
		const test_result = test_file.lint(prepared);

		expect(test_result.some((violation) => violation.rule_id === "typescript-fake-object")).toBe(false);
	});

	test("leaves Python records untouched by the TypeScript ready-rule prepass", () => {
		const fixture = new TypeScriptReadyRuleTestFixture("src/ready_rule_fixture.ts", "const value = 1;");
		const source = fixture.source_record();
		const python_source = { ...source, language: "python" as const };
		const prepass = new TypeScriptReadyRulePrepass(process.cwd(), new SourceText(), new LintStageTimer());

		expect(prepass.prepare_source(python_source)).toBe(python_source);
	});
});
