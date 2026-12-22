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
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { DECORATED_PLUGIN_SOURCE, SPECIALIZATION_SOURCE } from "tests/core/constants/ast_analysis/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint class metrics rules", () => {
	test("does not report public method count driven by an implemented interface", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const methods = ["one", "two", "three", "four", "five", "six", "seven"];
		const contract = methods.map((method) => `  ${method}(): number;`);
		const implementation = methods.map((method) => `  ${method}(): number { return 1; }`);
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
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
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		).toEqual([
			"class has too many non-public methods (found 16)",
			"class has too many public methods (found 16)",
		]);
	});

	test("recognizes state inherited from a project base class", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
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

	test("reports TypeScript class thresholds, callback fields, and interface exemptions", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"specialization.ts": SPECIALIZATION_SOURCE,
				"callbacks.ts": [
					"const callback = () => 1;",
					"const [array_callback] = [() => 2];",
					"class InlineCallbacks {",
					"  on_one = () => 1; on_two = () => 2; on_three = () => 3; on_four = () => 4;",
					"  run() {} reset() {}",
					"}",
					"class AliasedCallbacks { handler = callback; run() {} reset() {} }",
					"class ArrayAliasedCallbacks { handler = array_callback; run() {} reset() {} }",
					"interface Contract { run(): void; }",
					"interface ExtendedContract extends Contract {}",
					"class Adapter implements Contract { run() {} }",
					"class QualifiedAdapter implements External.Contract { run() {} }",
					"class Base { run() {} }",
					"class InheritedAdapter extends Base { run() {} }",
					"interface InvalidContract extends Base {}",
					"type PlainShape = { value: string; };",
					"interface InvalidShapeContract extends PlainShape {}",
					'class ShapeAdapter implements PlainShape { value = ""; }',
					"type LintSourceRecord = { file: string; };",
					'class PythonLintSourceRecord implements LintSourceRecord { file = ""; }',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const priorities_by_message = Object.fromEntries(
			violations.map((item) => [item.message(), item.scope_category()]),
		);

		expect({
			class_thresholds: priorities_by_message,
			inheritance_diagnostics: {
				base: violations.filter(
					(item) => item.rule_id() === "local-inheritance" && item.message().includes('"Base"'),
				).length,
				plain_shape: violations.filter(
					(item) => item.rule_id() === "local-inheritance" && item.message().includes('"PlainShape"'),
				).length,
				lint_source_record: violations.filter(
					(item) => item.rule_id() === "local-inheritance" && item.message().includes('"LintSourceRecord"'),
				).length,
			},
			info_count: violations.filter(
				(item) => item.message() === "class has many public methods (found 7)",
			).length,
			four_callbacks: violations.filter(
				(item) => item.message() === "class has 4 callback fields with default implementations",
			).length,
			one_callback: violations.filter(
				(item) => item.message() === "class has 1 callback fields with default implementations",
			).length,
			callback_class_minimum: violations.filter(
				(item) => item.file() === "callbacks.ts" && item.message() === "class has too few public methods (found 1)",
			).length,
		}).toEqual({
			class_thresholds: expect.objectContaining({
				"class has too few public methods (found 1)": "project",
				"class has many public methods (found 7)": "project",
				"class has too many public methods (found 16)": "project",
			}),
			info_count: 1,
			inheritance_diagnostics: { base: 2, plain_shape: 2, lint_source_record: 1 },
			four_callbacks: 1,
			one_callback: 2,
			callback_class_minimum: 1,
		});
	});

	test("keeps protocol classification structural and analyzes decorated methods", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const python_adapter_methods = Array.from({ length: 16 }, (_, index) => `    def method_${index + 1}(self) -> None: ...`);
		const python_adapter_implementations = Array.from(
			{ length: 16 },
			(_, index) => `    def method_${index + 1}(self) -> None:\n        return None`,
		);
		const python_adapter_private_methods = Array.from(
			{ length: 16 },
			(_, index) => `    def private_method_${index + 1}(self) -> None:\n        return None`,
		);
		const python_ordinary_public_methods = Array.from(
			{ length: 16 },
			(_, index) => `    def method_${index + 1}(self) -> None:\n        return None`,
		);
		const python_ordinary_private_methods = Array.from(
			{ length: 16 },
			(_, index) => `    def _method_${index + 1}(self) -> None:\n        return None`,
		);
		const python_protocol_lines = [
			"from typing import Protocol",
			"class Contract(Protocol):",
			"    def run(self) -> None: ...",
			"class ExtendedContract(Contract, Protocol):",
			"    def close(self) -> None: ...",
			"class Adapter(Contract):",
			"    def run(self) -> None:",
			"        return None",
			"class ConcreteProtocol(ConcreteBase, Protocol):",
			"    def read(self) -> str:",
			'        return ""',
			"class ConcreteBase:",
			"    def read(self) -> str:",
			'        return ""',
			"    def close(self) -> None:",
			"        return None",
			"class WidePythonAdapterProtocol(Protocol):",
			...python_adapter_methods,
			"class WidePythonAdapter(WidePythonAdapterProtocol):",
			...python_adapter_implementations,
			...python_adapter_private_methods,
			"class WideOrdinaryAdapter:",
			...python_ordinary_public_methods,
			"class WideOrdinaryPrivateClass:",
			...python_ordinary_private_methods,
			"class ConcreteAdapter(ConcreteBase):",
			"    def read(self) -> str:",
			'        return ""',
			"    def close(self) -> None:",
			"        return None",
			"PlainShape = dict[str, str]",
			"class ShapeAdapter(PlainShape):",
			"    pass",
		];
		const python_protocol_source = python_protocol_lines.join("\n");
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"protocol.py": python_protocol_source,
				"plugin.py": DECORATED_PLUGIN_SOURCE,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			inheritance_diagnostics: {
				concrete_base: violations.filter(
					(item) =>
						item.file() === "protocol.py" &&
						item.rule_id() === "local-inheritance" &&
						item.message().includes('"ConcreteBase"'),
				).length,
				plain_shape: violations.filter(
					(item) =>
						item.file() === "protocol.py" &&
						item.rule_id() === "local-inheritance" &&
						item.message().includes('"PlainShape"'),
				).length,
			},
			minimum_method_count: violations.filter((item) => item.message() === "class has too few public methods (found 1)")
				.length,
			maximum_method_count: violations
				.filter((item) => item.rule_id() === "class-method-max-count")
				.map((item) => item.message())
				.sort(),
			method_count_info: violations.filter((item) => item.rule_id() === "class-method-count-info").length,
			unused_plugin_callables: violations.filter(
				(item) => item.file() === "plugin.py" && item.rule_id() === "unused-callable",
			).length,
		}).toEqual({
			inheritance_diagnostics: { concrete_base: 2, plain_shape: 1 },
			minimum_method_count: 0,
			maximum_method_count: [
				"class has too many non-public methods (found 16)",
				"class has too many public methods (found 16)",
			],
			method_count_info: 0,
			unused_plugin_callables: 6,
		});
	});

	test("exempts adapter protocol implementations from informational method counts", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const methods = Array.from({ length: 7 }, (_, index) => `method_${index + 1}`);
		const python_adapter_methods = methods.map((method) => `    def ${method}(self) -> None: ...`);
		const python_implementation_methods = methods.map(
			(method) => `    def ${method}(self) -> None:\n        return None`,
		);
		const typescript_adapter = [
			`interface WideAdapterProtocol { ${methods.map((method) => `${method}(): void;`).join(" ")} }`,
			`class WideAdapter implements WideAdapterProtocol { ${methods.map((method) => `${method}(): void {}`).join(" ")} }`,
			`class WideOrdinary { ${methods.map((method) => `${method}(): void {}`).join(" ")} }`,
		].join("\n");
		const python_adapter_lines = [
			"from typing import Protocol",
			"class WideAdapterProtocol(Protocol):",
			...python_adapter_methods,
			"class WideAdapter(WideAdapterProtocol):",
			...python_implementation_methods,
			"class WideOrdinary:",
			...python_implementation_methods,
		];
		const python_adapter = python_adapter_lines.join("\n");
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT }),
			{
				"adapter-method-count.ts": typescript_adapter,
				"adapter-method-count.py": python_adapter,
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(
			violations
				.filter((item) => item.rule_id() === "class-method-count-info")
				.map((item) => item.file())
				.sort(),
		).toEqual(["adapter-method-count.py", "adapter-method-count.ts"]);
	});

	test("reports the same diagnostics when project files are parsed in reverse order", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const configuration = new LintRunConfiguration({ source_io: new SourceText(), file_io: new NodeFileIO(process.cwd()), ts_source_cache: new TypeScriptSourceFileCache(), python_import_index: new PythonImportFileIndex(new NodePathAdapter()), worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript), project_context_adapters: project_context_adapters_1, reporting_root: PROJECT_ROOT });
		const files = {
			"src/entry.ts": 'import { Child } from "./child";\nexport const child = new Child();\n',
			"src/child.ts": 'import { Parent } from "./parent";\nexport class Child extends Parent {}\n',
			"src/parent.ts": 'import "./child";\nexport class Parent {}\n',
		};
		const forward_request = fixture.fixture_lint_request(files);
		const forward_diagnostics = configuration
			.lint_report(forward_request.options, forward_request.mode)
			.report.violations.map((violation) =>
				JSON.stringify([
					violation.file(),
					violation.line(),
					violation.rule_id(),
					violation.message(),
					violation.hint(),
					violation.scope_category(),
				]),
			)
			.sort();
		const reverse_request = fixture.fixture_lint_request(files);
		const reverse_inputs = reverse_request.options.inputs;
		reverse_inputs.files.reverse();
		reverse_inputs.project_files.reverse();
		const reverse_diagnostics = configuration
			.lint_report(reverse_request.options, reverse_request.mode)
			.report.violations.map((violation) =>
				JSON.stringify([
					violation.file(),
					violation.line(),
					violation.rule_id(),
					violation.message(),
					violation.hint(),
					violation.scope_category(),
				]),
			)
			.sort();

		expect(forward_diagnostics).toEqual(reverse_diagnostics);
		expect(forward_diagnostics.some((diagnostic) => diagnostic.includes('"local-inheritance"'))).toBe(true);
	});
});
