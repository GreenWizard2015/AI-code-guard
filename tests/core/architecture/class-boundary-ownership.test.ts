import { NodePathAdapter } from "src/node_path_adapter";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/core/project-context/lint_project_context_creator";
import { ClassStructureReporter } from "src/analysis/metrics/class_structure_reporter";
import { EMPTY_MUTATED_FIELDS } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { RULE_IDS } from "src/linting/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { MixCollection } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/mix_collection";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("class boundary ownership", () => {
	test("does not exempt project files from class and function ownership checks", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const source = "class Service:\n    pass\n\ndef build():\n    return 1";
		const files = ["src/handlers/request.py", "src/handlers/configuration.py", "src/context.py"];
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			Object.fromEntries(files.map((file) => [file, source])),
			(production_lint_configuration, options, mode) => {
				const lint_report = production_lint_configuration.lint_report(options, mode);
				return lint_report.report.violations;
			},
		);
		const mixed_module_counts = Object.fromEntries(
			files.map((file) => [
				file,
				violations.filter((item) => item.rule_id() === "mixed-module" && item.file().endsWith(file)).length,
			]),
		);
		expect(mixed_module_counts).toEqual({
			"src/handlers/request.py": 1,
			"src/handlers/configuration.py": 1,
			"src/context.py": 1,
		});
	});

	test("allows exception classes to share a file with parsing functions", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const lengths = ["errors.ts", "errors.py"].map((file) => {
			const violations: ViolationContract[] = [];
			const collection = new MixCollection(
				new LintFileName(file),
				[
					test_fixture._ast_nodes.class_node({
						name: file.endsWith(".py") ? "AgentValidationException" : "AgentValidationError",
						start: 8,
						end: 20,
						base_class_names: [file.endsWith(".py") ? "ValueError" : "Error"],
						type_contract: false,
						protocol: false,
						methods: [],
					}),
				],
				[test_fixture._ast_nodes.callable_node({ name: "parse_response", start: 2, end: 6, argument_count: 1 })],
				new DiagnosticRule(RULE_IDS.mixed_module),
			);
			collection.append_mix_violations(violations);
			return violations.length;
		});
		expect(lengths).toEqual([0, 0]);
	});

	test("checks short local classes regardless of their names", () => {
		const results = ["RequestHandler", "ProxyServer", "PayloadError"].map((name) => {
			const violations: ViolationContract[] = [];
			const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
			const node = test_fixture._ast_nodes.class_node({
				name,
				start: 0,
				end: 1,
				lines: 1,
				sloc: 1,
				interfaces: [],
				base_class_names: [],
				extends_external_class: false,
				is_data_class: false,
				type_contract: false,
				protocol: false,
				callback_fields: 0,
				inline_callback_fields: 0,
				methods: [],
				fields: [],
				untyped_fields: [],
				dependencies: [],
			});
			const reporter = new ClassStructureReporter({
				stage_timer: new LintStageTimer(),
				violations,
				file_name: new LintFileName(`${name}.ts`),
				node,
				suppress_short_class: false,
				mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
				project_class_names: new Set(node.structure.base_class_names),
				project_contract_names: new Set(node.structure.interfaces ?? []),
				project_alias_names: new Set(),
				class_state: {
					constructor_injected_state: false,
					inherited_instance_state: false,
					inherited_state_names: new Set<string>(),
				},
			});
			reporter.report_sizes();
			return violations.some((item) => item.message().includes("class is too short"));
		});
		expect(results).toHaveLength(3);
		expect(results.every(Boolean)).toBe(true);
	});

	test("skips methods when the class extends an external framework base", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations: ViolationContract[] = [];
		const node = test_fixture._ast_nodes.class_node({
			name: "WebMcpProxyHandler",
			start: 0,
			end: 40,
			lines: 40,
			sloc: 40,
			interfaces: [],
			base_class_names: [],
			extends_external_class: true,
			is_data_class: false,
			type_contract: false,
			protocol: false,
			callback_fields: 0,
			inline_callback_fields: 0,
			methods: [{ name: "do_GET", start: 10, end: 12, argument_count: 1 }],
			fields: [],
			untyped_fields: [],
			dependencies: [],
		});
		const reporting = new ClassStructureReporter({
			stage_timer: new LintStageTimer(),
			violations,
			file_name: new LintFileName("tools/webmcp/core/proxy_handler.py"),
			node,
			suppress_short_class: false,
			mutated_readonly_fields: EMPTY_MUTATED_FIELDS,
			project_class_names: new Set(node.structure.base_class_names),
			project_contract_names: new Set(node.structure.interfaces ?? []),
			project_alias_names: new Set(),
			class_state: {
				constructor_injected_state: false,
				inherited_instance_state: false,
				inherited_state_names: new Set<string>(),
			},
		});
		reporting.report_class_methods();

		expect(violations.some((item) => item.message().includes("method is too short"))).toBe(false);
	});

	test("skips method length metrics for classes extending external bases", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());

		const violations: ViolationContract[] = [];
		const source = [
			"class ExternalHandler extends HttpHandler {",
			"  veryLongExternalHandlerMethodName() { return 1; }",
			"}",
		].join("\n");
		const parsed_violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{ "external-handler.ts": source },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		violations.push(...parsed_violations);

		expect(violations.map((item) => item.message())).not.toEqual(
			expect.arrayContaining([expect.stringContaining("method has")]),
		);
	});

	test("resolves aliased external bases by their defining module", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"local.ts": "export class Base {}",
			"child.ts": [
				'import { ExternalBase as Base } from "external-package";',
				"export class Child extends Base {",
				"  run(): void {}",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(item) => item.file() === "child.ts" && item.message() === 'declaration inherits from non-contract base "Base"',
			),
		).toBe(false);
	});

	test("keeps project aliases local when the import uses a source-root specifier", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"src/base.ts": "export class Base { public value = 1; }",
			"src/child.ts": [
				'import { Base } from "src/base";',
				"export class Child extends Base {",
				"  public value = 2;",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(item) =>
					item.file().includes("src/child.ts") &&
					item.message() === 'declaration inherits from non-contract base "Base"',
			),
		).toBe(true);
	});

	test("keeps renamed project bases local", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"src/base.ts": "export class Base { public value = 1; }",
			"src/child.ts": [
				'import { Base as RenamedBase } from "src/base";',
				"export class Child extends RenamedBase {",
				"  public value = 2;",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(item) =>
					item.file().includes("src/child.ts") &&
					item.message() === 'declaration inherits from non-contract base "RenamedBase"',
			),
		).toBe(true);
	});

	test("keeps namespace-imported project bases local", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"src/base.ts": "export class Base { public value = 1; }",
			"src/child.ts": [
				'import * as namespace from "src/base";',
				"export class Child extends namespace.Base {",
				"  public value = 2;",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations.some(
				(item) =>
					item.file().includes("src/child.ts") &&
					item.message() === 'declaration inherits from non-contract base "namespace.Base"',
			),
		).toBe(true);
	});

	test("does not treat an external barrel member as a local namespace base", () => {
		const adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = adapter_assembly.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const files = {
			"barrel.ts": 'export { ExternalBase } from "external-package";',
			"child.ts": [
				'import * as namespace from "./barrel";',
				"export class Child extends namespace.ExternalBase {",
				"  public value = 1;",
				"}",
			].join("\n"),
		};
		const violations = test_fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((item) => item.file().includes("child.ts") && item.rule_id() === "local-inheritance")).toBe(
			false,
		);
	});
});
