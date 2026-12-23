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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("dynamic class behavior analysis", () => {
	test("reports dynamic factories, static methods, and dynamic execution", () => {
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
				"dynamic-container.ts": [
					"declare const module_name: string;",
					"require(module_name);",
					"declare const enabled: boolean;",
					'void [enabled && console.log("array")];',
					'void { value: enabled && console.log("property") };',
				].join("\n"),
				"dynamic-type.ts": ["const type_alias = type;", "const Model = type_alias('Model', {}, {});"].join("\n"),
				"dynamic-type-alias.py": [
					"import builtins",
					"type_factory = builtins.type",
					'Candidate = type_factory("Candidate", (), {})',
					"destructured_type, ignored = (builtins.type, None)",
					'DestructuredCandidate = destructured_type("DestructuredCandidate", (), {})',
					"builtins_alias = builtins",
					'OtherCandidate = builtins_alias.type("OtherCandidate", (), {})',
				].join("\n"),
				"dynamic-type-map.py": [
					"from builtins import type as type_factory",
					'factories = {"type": type_factory}',
					'dynamic_class = factories["type"]("DynamicClass", (), {})',
				].join("\n"),
				"static-method.py": [
					"class Rate:",
					"    @staticmethod",
					"    def control(value: int) -> int:",
					"        return value * 2",
					"    def candidate(value: int) -> int:",
					"        return value * 2",
					"    candidate = staticmethod(candidate)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((item) => item.message());
		expect({
			dynamic_class_construction:
				messages.filter((message) => message === "avoid dynamic class construction with type(...)").length > 0,
			static_methods: messages.filter((message) => message === "avoid static methods").length,
			dynamic_imports: messages.includes("avoid dynamic imports"),
			conditional_execution: violations.filter((item) => item.rule_id() === "conditional-execution").length,
		}).toEqual({
			dynamic_class_construction: true,
			static_methods: 2,
			dynamic_imports: true,
			conditional_execution: 2,
		});
	});

	test("reports prototype mutation, temporary-result access, and repeated branch comparisons", () => {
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
				"prototype-key-alias.ts": [
					"class Constructor {}",
					"const prototype_name = 'prototype';",
					"Constructor[prototype_name].run = function run(): void {};",
				].join("\n"),
				"prototype-wrapper.ts": [
					"class Constructor {}",
					"((Constructor.prototype) satisfies object).run = function run(): void {};",
				].join("\n"),
				"prototype-value-alias.ts": [
					"class Constructor {}",
					"const PROTOTYPE = Constructor.prototype;",
					"PROTOTYPE.run = function run(): void {};",
					"PROTOTYPE.reset = function reset(): void {};",
				].join("\n"),
				"temporary-result.ts": "(new Date() as Date).toISOString();",
				"prototype-mutation.ts": [
					"class Base { public run(): void { return; } }",
					"class Candidate {}",
					"Object.setPrototypeOf(Candidate.prototype, Base.prototype);",
				].join("\n"),
				"branches.ts": [
					"function render(kind: string) {",
					'  if (kind === "A") return "a";',
					'  else if (kind === "B") return "b";',
					'  return "other";',
					"}",
				].join("\n"),
				"repeated-prefix.ts": [
					"function render(kind: string) {",
					'  if (kind === "A") return "first";',
					'  else if (kind === "A") return "second";',
					'  else if (kind.length > 1) return "non-equality";',
					'  return "other";',
					"}",
				].join("\n"),
				"mixed-after-repeat.ts": [
					"function render(kind: string) {",
					'  if (kind === "A") return "first";',
					'  else if (kind === "A") return "second";',
					'  else if (other === "B") return "different";',
					'  return "other";',
					"}",
				].join("\n"),
				"branches.py": [
					"def render(kind):",
					'    if kind == "A":',
					'        return "a"',
					'    elif kind == "B":',
					'        return "b"',
					'    return "other"',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const finding_counts = {
			prototype_assignments: violations.filter((item) => item.rule_id() === "typescript-prototype-assignment").length,
			temporary_result_access: violations.filter((item) => item.rule_id() === "temporary-result-access").length,
			repeated_branch_comparisons: violations.filter(
				(item) => item.message() === "repeated comparisons of one variable should use a lookup map",
			).length,
		};
		expect(finding_counts).toEqual({
			prototype_assignments: 5,
			temporary_result_access: 1,
			repeated_branch_comparisons: 3,
		});
	});

	test("reports mutable prototype aliases only while they retain the prototype", () => {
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
				"mutable-prototype.ts": [
					'class User { load(): string { return "original"; } }',
					"function replace_load(): void {",
					"\tlet user_prototype = User.prototype;",
					'\tuser_prototype.load = function (): string { return "replacement"; };',
					"}",
				].join("\n"),
				"reassigned-prototype.ts": [
					'class User { load(): string { return "original"; } }',
					"function replace_load(): void {",
					"\tlet user_prototype: typeof User.prototype = User.prototype;",
					"\tuser_prototype = Object.create(null);",
					'\tuser_prototype.load = function (): string { return "replacement"; };',
					"}",
				].join("\n"),
				"assigned-prototype.ts": [
					'class User { load(): string { return "original"; } }',
					"function replace_load(): void {",
					"\tlet user_prototype: typeof User.prototype = Object.create(null);",
					"\tuser_prototype = User.prototype;",
					'\tuser_prototype.load = function (): string { return "replacement"; };',
					"}",
				].join("\n"),
				"conditionally-assigned-prototype.ts": [
					'class User { load(): string { return "original"; } }',
					"function replace_load(should_replace: boolean): void {",
					"\tlet user_prototype: typeof User.prototype = Object.create(null);",
					"\tif (should_replace) {",
					"\t\tuser_prototype = User.prototype;",
					"\t}",
					'\tuser_prototype.load = function (): string { return "replacement"; };',
					"}",
				].join("\n"),
				"shadowed-prototype.ts": [
					'class User { load(): string { return "original"; } }',
					"const user_prototype = User.prototype;",
					"function replace_load(user_prototype: { load: () => string }): void {",
					'\tuser_prototype.load = function (): string { return "replacement"; };',
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const prototype_assignment_files = violations
			.filter((item) => item.rule_id() === "typescript-prototype-assignment")
			.map((item) => item.file())
			.sort();
		expect({
			count: prototype_assignment_files.length,
			first_files: prototype_assignment_files.slice(0, 2),
			last_file: prototype_assignment_files[2],
		}).toEqual({
			count: 3,
			first_files: ["assigned-prototype.ts", "conditionally-assigned-prototype.ts"],
			last_file: "mutable-prototype.ts",
		});
	});
});
