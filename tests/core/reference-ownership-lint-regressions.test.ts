import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import "src/analysis/callable_usage/callable_usage";
import { describe, expect, test } from "@jest/globals";
import { INSTANCE_PROPERTY_SIDE } from "src/constants";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptCallReturns } from "src/parser/references/identity/calls/type_script_call_returns";
import { TypeScriptCallReturnAnalysis } from "src/parser/type_script_call_return_analysis";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
import ts from "typescript";

describe("reference ownership lint regressions", () => {
	test("resolves inherited method usage to its declaration file", () => {
		const project_context_adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters_1 = project_context_adapter_assembly.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const lint_configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const result = fixture.with_lint_request(
			lint_configuration,
			{
				"base.ts": "export class Base { execute(): number { return 1; } }",
				"child.ts": "import { Base } from './base'; export class Child extends Base {}",
				"consumer.ts": "import { Child } from './child'; const child = new Child(); child.execute();",
			},
			(production_lint_configuration, options, mode) => {
				const execution = production_lint_configuration.lint_report(options, mode);
				const consumer_sources = execution.context.files().filter((source) => source.relative_path === "consumer.ts");
				const call_references = consumer_sources.flatMap((source) => {
					const { call_references } = source.normalized_ast.references;
					return call_references.filter((reference) => reference.name === "execute");
				});
				return {
					violations: execution.report.violations,
					references: call_references,
				};
			},
		);
		expect(result.references).toEqual([
			expect.objectContaining({ kind: "method", name: "execute", target_file: "base.ts", owner: "Child" }),
		]);
		expect(
			result.violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "base.ts" || file === "child.ts"),
		).toEqual([]);
	});

	test("reuses imported callable return analysis across aliases", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const references = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"service.ts": [
					"export class Service { execute(): number { return 1; } }",
					"export function create_service(): Service { return new Service(); }",
				].join("\n"),
				"consumer.ts": [
					"import { Service, create_service as first_factory, create_service as second_factory } from './service';",
					"first_factory().execute();",
					"second_factory().execute();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) => {
				const execution = production_lint_configuration.lint_report(options, mode);
				const consumer = execution.context.files().find((source) => source.relative_path === "consumer.ts");
				if (consumer === undefined) {
					return [];
				}
				const { references } = consumer.normalized_ast;
				return references.call_references.filter((reference) => reference.name === "execute");
			},
		);
		expect(references).toEqual([
			expect.objectContaining({ kind: "method", name: "execute", owner: "Service" }),
			expect.objectContaining({ kind: "method", name: "execute", owner: "Service" }),
		]);
	});

	test("preserves local factory return owners when reusing the file analysis", () => {
		const project_context_adapter_assembly = new ProjectContextAdapterAssembly();
		const project_context_adapters = project_context_adapter_assembly.adapters();
		const source = ts.createSourceFile(
			"service.ts",
			"class Service {}\nconst local_factory = (): Service => new Service();",
			ts.ScriptTarget.Latest,
			true,
		);
		const source_file_map_cache = new SourceFileMapCache();
		const source_files = new Map<string, ts.SourceFile>();
		const context_adapters = project_context_adapters;
		const ast_adapters = context_adapters.typescript_ast_adapters;
		const call_returns = new TypeScriptCallReturns(
			{
				source_file: source,
				aliases: new Map<string, string>(),
				project_root: process.cwd(),
				path_adapter: context_adapters.node_path_adapter,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: new InMemoryProjectSourceIO(new Map(), context_adapters.node_path_adapter),
				call_return_analysis: new TypeScriptCallReturnAnalysis(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(call_returns.owner_for("local_factory", "", INSTANCE_PROPERTY_SIDE)).toBe("Service");
	});

	test("keeps static and instance field references on their declaration files", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"static-dependency.ts": "export class StaticDependency { execute(): number { return 1; } }",
				"instance-dependency.ts": "export class InstanceDependency { execute(): number { return 2; } }",
				"consumer.ts": [
					"import { StaticDependency } from './static-dependency';",
					"import { InstanceDependency } from './instance-dependency';",
					"class Service {",
					"  static dependency = new StaticDependency();",
					"  dependency = new InstanceDependency();",
					"  static run(): number { return Service.dependency.execute(); }",
					"  run(): number { return this.dependency.execute(); }",
					"}",
					"Service.run(); new Service().run();",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.file())
				.filter((file) => file === "static-dependency.ts" || file === "instance-dependency.ts"),
		).toEqual([]);
	});
});
