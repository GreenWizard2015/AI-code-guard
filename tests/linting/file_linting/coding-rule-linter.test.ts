import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { DEFAULT_CODING_RULE_LINTER_OPTIONS } from "src/linting/constants";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptReadyRuleTestFixture } from "tests/linting/file_linting/type_script_ready_rule_test_fixture";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("coding rule linter", () => {
	test("applies production rules through the file linter", () => {
		const text = "jest.spyOn(console, 'warn');\ntest('output', () => { expect(true).toBe(true); });";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/console.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(test_context.source_ast(), new LintStageTimer());
		const rule_ids = violations.map((violation) => violation.rule_id()).sort();

		expect(rule_ids).toContain("typescript-console-mock-in-test");
	});

	test("runs standalone file diagnostics without project scope", () => {
		const ast_options_factory = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const fixture = new TypeScriptReadyRuleTestFixture(
			"tests/object-console.test.ts",
			"const globals = { console };\nglobals.console.log('result');\ntest('result', () => { expect(true).toBe(true); });",
			new SourceFileMapCache(),
			ast_options_factory,
		);
		const rule_ids = fixture
			.baseline()
			.map(({ rule_id }) => rule_id)
			.sort();

		expect(rule_ids.join("\n")).toBe(
			"mixed-module\nmodule-constants-separation\ntest-hidden-operations\ntypescript-console-in-test\ntypescript-jest-describe-count\ntypescript-jest-test-in-describe\ntypescript-module-constant-case",
		);
	});

	test("rejects parenthesized assertions outside test callbacks", () => {
		const text =
			"expect(value);\n(expect)(value);\nconst check = expect;\ncheck(value);\ntest('result', () => { expect(true).toBe(true); });";
		const fixture = new TypeScriptReadyRuleTestFixture(
			"tests/example.test.ts",
			text,
			new SourceFileMapCache(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const findings = fixture
			.baseline()
			.filter(({ rule_id }) => rule_id === "assertion-outside-test")
			.map(({ line, message, rule_id }) => ({ line, message, rule_id }))
			.sort((left, right) => left.line - right.line);

		expect(findings.map((finding) => `${finding.line}:${finding.message}:${finding.rule_id}`).join("\n")).toBe(
			"1:test assertions must stay inside test cases:assertion-outside-test\n2:test assertions must stay inside test cases:assertion-outside-test\n4:test assertions must stay inside test cases:assertion-outside-test",
		);
	});

	test("dispatches selected ready-rule diagnostics in source order with identity", () => {
		const file = "src/ready_rule_fixture.ts";
		const text = [
			'const Bad_name = input["field"];',
			"class badClass { badMethod(badParameter: string) { return Object.assign({}, { bad_property: badParameter }); } }",
			"const handler = { run() {} };",
		].join("\n");
		const fixture = new TypeScriptReadyRuleTestFixture(
			file,
			text,
			new SourceFileMapCache(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const diagnostics = fixture.baseline();
		const selected_rules = {
			literal_object_access: diagnostics.some(({ rule_id }) => rule_id === "typescript-literal-object-access"),
			module_constant_case: diagnostics.some(({ rule_id }) => rule_id === "typescript-module-constant-case"),
			object_assign: diagnostics.some(({ rule_id }) => rule_id === "typescript-object-assign"),
			fake_object: diagnostics.some(({ rule_id }) => rule_id === "typescript-fake-object"),
		};

		const source_identity_preserved = diagnostics.every(({ file: source_file }) => source_file === file);
		const ordered_by_source_line = diagnostics.every(({ line }, index) => {
			if (index === 0) {
				return true;
			}
			const previous = diagnostics[index - 1];
			if (previous === undefined) {
				return false;
			}
			return previous.line <= line;
		});

		expect({ source_identity_preserved, selected_rules, ordered_by_source_line }).toEqual({
			source_identity_preserved: true,
			selected_rules: {
				literal_object_access: true,
				module_constant_case: true,
				object_assign: true,
				fake_object: true,
			},
			ordered_by_source_line: true,
		});
	});

	test("keeps ready-rule diagnostics inactive for an empty source", () => {
		const fixture = new TypeScriptReadyRuleTestFixture(
			"src/empty.ts",
			"",
			new SourceFileMapCache(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const rule_ids = fixture.baseline().map(({ rule_id }) => rule_id);

		expect(rule_ids).not.toContain("typescript-literal-object-access");
	});

	test.each([
		{ kind: "production", file: "src/ready_rule_fixture.ts" },
		{ kind: "test", file: "tests/ready_rule_fixture.test.ts" },
	])("keeps ready-rule diagnostics scoped to the $kind source file", ({ file }) => {
		const fixture = new TypeScriptReadyRuleTestFixture(
			file,
			'const Bad_name = input["field"]; const handler = { run() {} };',
			new SourceFileMapCache(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const diagnostics = fixture.baseline().map(({ file: source_file, rule_id }) => ({ file: source_file, rule_id }));

		expect(diagnostics.every((violation) => violation.file === file)).toBe(true);
	});

	test.each([
		{ kind: "production", file: "src/ready_rule_fixture.ts", active: true },
		{ kind: "test", file: "tests/ready_rule_fixture.test.ts", active: false },
	])("checks fake-object activation for $kind files", ({ file, active }) => {
		const fixture = new TypeScriptReadyRuleTestFixture(
			file,
			'const Bad_name = input["field"]; const handler = { run() {} };',
			new SourceFileMapCache(),
			new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
		);
		const diagnostics = fixture.baseline();

		expect(diagnostics.some(({ rule_id }) => rule_id === "typescript-fake-object")).toBe(active);
	});
});
