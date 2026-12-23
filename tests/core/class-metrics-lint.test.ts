import { expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint class metrics rules", () => {
	test("does not report public method count driven by an implemented interface", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const methods = ["one", "two", "three", "four", "five", "six", "seven"];
		const contract = methods.map((method) => `  ${method}(): number;`);
		const implementation = methods.map((method) => `  ${method}(): number { return 1; }`);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"wide-adapter.ts": [
					`interface WideContract {\n${contract.join("\n")}\n}`,
					`class WideAdapter implements WideContract {\n${implementation.join("\n")}\n}`,
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "class-method-count-info")).toEqual([]);
	});

	test("exempts AdapterProtocol implementations from method maxima", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const public_methods = Array.from({ length: 16 }, (_, index) => `method_${index + 1}`);
		const private_methods = Array.from({ length: 16 }, (_, index) => `private_method_${index + 1}`);
		const wide_folder_adapter_lines = [
			"class WideFolderAdapter implements FolderAdapterProtocol {",
			"  run(): void {}",
			...private_methods.map((method) => `  private ${method}(): void {}`),
			"}",
		];
		const wide_folder_adapter_source = wide_folder_adapter_lines.join("\n");
		const wide_ordinary_adapter_lines = [
			"class WideOrdinaryAdapter {",
			...public_methods.map((method) => `  ${method}(): number { return 1; }`),
			"}",
		];
		const wide_ordinary_adapter_source = wide_ordinary_adapter_lines.join("\n");
		const wide_ordinary_private_class_lines = [
			"class WideOrdinaryPrivateClass {",
			...private_methods.map((method) => `  private ${method}(): void {}`),
			"}",
		];
		const wide_ordinary_private_class_source = wide_ordinary_private_class_lines.join("\n");
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"adapter-method-limits.ts": [
					`interface FileAdapterProtocol {\n${public_methods.map((method) => `  ${method}(): number;`).join("\n")}\n}`,
					`class WideFileAdapter implements FileAdapterProtocol {\n${public_methods.map((method) => `  ${method}(): number { return 1; }`).join("\n")}\n}`,
					"interface FolderAdapterProtocol { run(): void; }",
					wide_folder_adapter_source,
					wide_ordinary_adapter_source,
					wide_ordinary_private_class_source,
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "class-method-max-count")
				.map((item) => item.message())
				.sort(),
		).toEqual(["class has too many non-public methods (found 16)", "class has too many public methods (found 16)"]);
	});

	test("recognizes state inherited from a project base class", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"src/project_rule.ts": [
					"export abstract class ProjectRule {",
					"  private readonly cache: WeakMap<object, string>;",
					"  public constructor(cache: WeakMap<object, string>) { this.cache = cache; }",
					"  protected cache_contains(key: object): boolean { return this.cache.has(key); }",
					"  protected abstract collect(): string[];",
					"}",
				].join("\n"),
				"src/first_rule.ts": [
					"import { ProjectRule } from './project_rule';",
					"export class FirstRule extends ProjectRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/second_rule.ts": [
					"import { ProjectRule } from './project_rule';",
					"export class SecondRule extends ProjectRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/third_rule.ts": [
					"import { ProjectRule } from './project_rule';",
					"export class ThirdRule extends ProjectRule { protected collect(): string[] { return []; } }",
				].join("\n"),
				"src/fourth_rule.ts": [
					"import { ProjectRule } from './project_rule';",
					"export class FourthRule extends ProjectRule { protected collect(): string[] { return []; } }",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "stateless-class")
				.map((item) => item.file())
				.sort(),
		).toEqual([]);
	});

	test("checks cross-file interface inheritance when the source has no class declaration", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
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
				"src/base.ts": "export class Base {}",
				"src/invalid_contract.ts": [
					'import { Base } from "./base";',
					"export interface InvalidContract extends Base {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const inheritance_violations = violations.filter(
			(item) =>
				item.file() === "src/invalid_contract.ts" &&
				item.rule_id() === "local-inheritance" &&
				item.message().includes('"Base"'),
		);

		expect(inheritance_violations).toHaveLength(1);
	});
});
