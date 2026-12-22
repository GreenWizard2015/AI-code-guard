import { describe, expect, test } from "@jest/globals";
import { PythonSourceFiles } from "src/core/context/python_source_files";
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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("coding lint rule contracts", () => {
	test("recognizes Python files regardless of suffix case", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const python_ast_data = test_fixture.python_ast_data();
		const source_files = new PythonSourceFiles([], new Map(), python_ast_data);
		expect({
			lowercase: source_files.supports("registry.py"),
			uppercase: source_files.supports("registry.PY"),
		}).toEqual({ lowercase: true, uppercase: true });
	});

	test("rejects a direct console spy in a test", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text =
			"const output = jest.spyOn(console, 'warn');\ntest('output', () => { expect(output).toBeDefined(); });";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter((item) => item.rule_id() === "runtime-patching" || item.rule_id() === "typescript-console-mock-in-test")
			.map((item) => item.rule_id())
			.sort();
		expect(finding_ids).toEqual(["runtime-patching", "typescript-console-mock-in-test"]);
	});

	test("rejects a computed console spy in a test", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text = 'jest[("spyOn")](console, "warn");\ntest("output", () => { expect(true).toBe(true); });';
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter((item) => item.rule_id() === "typescript-console-mock-in-test")
			.map((item) => item.rule_id());
		expect(finding_ids).toEqual(["typescript-console-mock-in-test"]);
	});

	test("rejects invoking a console spy alias in a test", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text = "const spy = jest.spyOn;\nspy(console, 'warn');\ntest('output', () => { expect(true).toBe(true); });";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter((item) => item.rule_id() === "runtime-patching" || item.rule_id() === "typescript-console-mock-in-test")
			.map((item) => item.rule_id())
			.sort();
		expect(finding_ids).toEqual(["runtime-patching", "typescript-console-mock-in-test"]);
	});

	test("keeps implementation classes forbidden at the project type boundary", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const source_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const source_file = source_fixture.create(
			"user.ts",
			'export class User { public value(): string { return ""; } }\n',
		);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const context = new ASTVerifierTestContext({
			source_file: source_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const direct_linter = new CodingRuleLinter({
			rule_scope: context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: source_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const file_findings = direct_linter.lint_typescript(context.source_ast(), new LintStageTimer());

		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"user.ts": 'export class User { public value(): string { return ""; } }\n',
				"consumer.ts": "export function consume(user: User): void { void user; }\n",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(file_findings.some((item) => item.rule_id() === "project-type-boundary")).toBe(false);
		expect(violations.some((item) => item.rule_id() === "project-type-boundary")).toBe(true);
	});

	test("rejects direct console calls in tests", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text = "console.log('result');\ntest('result', () => { expect(true).toBe(true); });";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter((item) => item.rule_id() === "typescript-console-in-test")
			.map((item) => item.rule_id());
		expect(finding_ids).toEqual(["typescript-console-in-test"]);
	});

	test("reports the string-key console access in tests", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text = 'console["log"]("result");\ntest("result", () => { expect(true).toBe(true); });';
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter(
				(item) =>
					item.rule_id() === "typescript-console-in-test" || item.rule_id() === "typescript-literal-object-access",
			)
			.map((item) => item.rule_id())
			.sort();
		expect(finding_ids).toEqual(["typescript-console-in-test", "typescript-literal-object-access"]);
	});

	test("rejects invoking a console method alias in tests", () => {
		const type_script_ast_adapters = new TypeScriptAstAdapters();
		const type_script_dependencies = type_script_ast_adapters.dependencies();
		const text = "const write = console.log;\nwrite('result');\ntest('result', () => { expect(true).toBe(true); });";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("tests/example.test.ts", text);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_context = new ASTVerifierTestContext({
			source_file: ast_file.source_file_node(),
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const source_ast = test_context.source_ast();
		const linter = new CodingRuleLinter({
			rule_scope: test_context,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(type_script_dependencies.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_typescript(source_ast, new LintStageTimer());
		const finding_ids = violations
			.filter((item) => item.rule_id() === "typescript-console-in-test")
			.map((item) => item.rule_id());
		expect(finding_ids).toEqual(["typescript-console-in-test"]);
	});
});
