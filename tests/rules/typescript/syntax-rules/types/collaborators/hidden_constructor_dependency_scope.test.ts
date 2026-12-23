import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { ConstructorScopeDeclarationIndex } from "src/rules/typescript/syntax-rules/types/collaborators/constructor_scope_declaration_index";
import { HiddenConstructorDependency } from "src/rules/typescript/syntax-rules/types/collaborators/hidden_constructor_dependency";
import { TypeScriptProjectClassBindings } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_project_class_bindings";
import { ZeroArgumentConstructorScopeBindings } from "src/rules/typescript/syntax-rules/types/collaborators/zero_argument_constructor_scope_bindings";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("hidden constructor dependency", () => {
	test("activates the production rule for a TypeScript source", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const binding_adapters = {
			callables: ast_adapters.declarations.callables,
			members: ast_adapters.declarations.members,
			named_declarations: ast_adapters.declarations.named,
			expression_shape: ast_adapters.expressions.shape,
			module_bindings: ast_adapters.module_analysis.module_bindings,
		};
		const declarations = new ConstructorScopeDeclarationIndex(ast_adapters);
		const scope_bindings = new ZeroArgumentConstructorScopeBindings(declarations, binding_adapters);
		const project_classes = new TypeScriptProjectClassBindings(scope_bindings, ast_adapters);
		const rule = new HiddenConstructorDependency(project_classes, ast_adapters);

		expect(rule.active_for("class Scheduler {}")).toBe(true);
	});

	test("ignores TypeScript standard-library and third-party classes", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"scheduler.ts": [
					'import { Clock as ExternalClock } from "third-party";',
					"class Clock {}",
					"class Scheduler {",
					"  public constructor() {",
					"    new Clock();",
					"    new Map();",
					"    new Set();",
					"    new Array();",
					"    new ExternalClock();",
					"  }",
					"}",
				].join("\n"),
			},
		);

		expect(
			violations.filter((item) => item.rule_id() === "hidden-constructor-dependency").map((item) => item.line()),
		).toEqual([5]);
	});

	test("ignores Python standard-library, third-party, list, and dict constructors", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.collect_fixture_violations_with(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"scheduler.py": [
					"from pathlib import Path",
					"from third_party import ExternalClock",
					"class Clock:",
					"    pass",
					"class Scheduler:",
					"    def __init__(self):",
					"        self.clock = Clock()",
					"        self.path = Path()",
					"        self.external = ExternalClock()",
					"        self.items = list()",
					"        self.mapping = dict()",
				].join("\n"),
			},
		);

		expect(
			violations.filter((item) => item.rule_id() === "hidden-constructor-dependency").map((item) => item.line()),
		).toEqual([7]);
	});
});
