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
import {
	MIXED_MODULE_DECLARATION_FILES,
	OVERSIZED_MODULE_FILES,
	SMALL_MODULE_DECLARATION_FILES,
	UNLIMITED_CONSTANT_FILES,
} from "tests/bridge/ts/core/constants";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint module constants", () => {
	test("reports module declarations in TypeScript and Python", () => {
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
			OVERSIZED_MODULE_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			typescript: violations.filter((item) => {
				if (item.rule_id() !== "module-constants-separation") {
					return false;
				}
				return item.file().endsWith("service.ts");
			}).length,
			python: violations.filter((item) => {
				if (item.rule_id() !== "module-constants-separation") {
					return false;
				}
				return item.file().endsWith("service.py");
			}).length,
		}).toEqual({ typescript: 1, python: 1 });
	});

	test("accepts focused type and protocol modules", () => {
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
				"analysis_types.ts": "export type AnalysisOptions = { enabled: boolean };",
				"cache_protocols.ts": "export interface CacheContract { read(key: string): string; }",
				"wrong_name.ts": "export class Example {}\n",
				"message.ts": '// Привет\nexport const message = "Welcome";\n',
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			declaration_separation: violations.filter((item) =>
				["module-types-separation", "module-protocols-separation"].includes(item.rule_id()),
			),
			single_class_file_name: violations
				.filter((item) => item.rule_id() === "single-class-file-name")
				.map((item) => item.file()),
			non_english_source: violations
				.filter((item) => item.rule_id() === "non-english-source-text")
				.map((item) => item.file()),
		}).toEqual({
			declaration_separation: [],
			single_class_file_name: ["wrong_name.ts"],
			non_english_source: ["message.ts"],
		});
	});

	test("keeps Python data classes together and separate from implementation code", () => {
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
				"tests/models_test.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class FirstModel:",
					"    name: str",
					"@dataclass",
					"class SecondModel:",
					"    value: int",
				].join("\n"),
				"tests/proxy/files/runtime/files_test_runtime.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class FileHttpRequest:",
					"    connection: object",
					"    path: str",
					"class FileTestRuntime:",
					"    def prepare(self) -> None:",
					"        return None",
				].join("\n"),
				"tests/mixed_function_test.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class RequestData:",
					"    name: str",
					"def handle_request() -> None:",
					"    return None",
				].join("\n"),
				"tests/mixed_value_test.py": [
					"from dataclasses import dataclass",
					"@dataclass",
					"class RequestData:",
					"    name: str",
					"module_value = 1",
				].join("\n"),
				"tests/types.py": [
					"from dataclasses import dataclass",
					"from typing import TypeAlias",
					"@dataclass",
					"class RequestData:",
					"    name: str",
					"RequestName: TypeAlias = str",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const separated_type_files = new Set(
			violations.filter((item) => item.rule_id() === "module-types-separation").map((item) => item.file()),
		);
		const separated_type_file_count = violations.filter((item) => item.rule_id() === "module-types-separation").length;
		expect({
			mixed_function_test: separated_type_files.has("tests/mixed_function_test.py"),
			mixed_value_test: separated_type_files.has("tests/mixed_value_test.py"),
			proxy_runtime: separated_type_files.has("tests/proxy/files/runtime/files_test_runtime.py"),
			types_module: separated_type_files.has("tests/types.py"),
			count: separated_type_file_count,
		}).toEqual({
			mixed_function_test: true,
			mixed_value_test: true,
			proxy_runtime: true,
			types_module: true,
			count: 4,
		});
	});

	test("reports module declarations without a size threshold", () => {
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
			SMALL_MODULE_DECLARATION_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const typescript_rules = new Set(
			violations.filter((item) => item.file().endsWith("service.ts")).map((item) => item.rule_id()),
		);
		const python_rules = new Set(
			violations.filter((item) => item.file().endsWith("service.py")).map((item) => item.rule_id()),
		);
		expect({
			typescript_constants: typescript_rules.has("module-constants-separation"),
			typescript_types: typescript_rules.has("module-types-separation"),
			typescript_protocols: typescript_rules.has("module-protocols-separation"),
			python_constants: python_rules.has("module-constants-separation"),
			python_types: python_rules.has("module-types-separation"),
			python_protocols: python_rules.has("module-protocols-separation"),
		}).toEqual({
			typescript_constants: true,
			typescript_types: true,
			typescript_protocols: true,
			python_constants: true,
			python_types: true,
			python_protocols: true,
		});
	});

	test("applies the maximum file size to constants modules", () => {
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
			UNLIMITED_CONSTANT_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			typescript_content: violations.filter((item) => {
				if (item.rule_id() !== "constants-file-content") {
					return false;
				}
				return item.file().endsWith("constants.ts");
			}).length,
			python_content: violations.filter((item) => {
				if (item.rule_id() !== "constants-file-content") {
					return false;
				}
				return item.file().endsWith("constants.py");
			}).length,
			typescript_max: violations.some((item) => {
				if (!item.file().endsWith("constants.ts")) {
					return false;
				}
				return item.rule_id() === "file-max-size";
			}),
		}).toEqual({ typescript_content: 3, python_content: 3, typescript_max: true });
	});

	test("suggests the sibling constants file", () => {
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
				"a/b/service.ts":
					"const OPTIONS = {\n  first: true,\n  second: true,\n  third: true,\n  fourth: true,\n  fifth: true,\n  sixth: true,\n  seventh: true,\n  eighth: true,\n  ninth: true,\n  tenth: true,\n  eleventh: true,\n  twelfth: true,\n  thirteenth: true,\n  fourteenth: true,\n  fifteenth: true,\n};",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect({
			dedicated: violations.some((item) => item.message().includes("a/b/constants.ts")),
			focused: violations.some((item) => item.message().includes("or a focused file")),
		}).toEqual({ dedicated: true, focused: true });
	});

	test("reports all module declarations in ordinary files", () => {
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
			MIXED_MODULE_DECLARATION_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const typescript_rules = new Set(
			violations.filter((item) => item.file().endsWith("service.ts")).map((item) => item.rule_id()),
		);
		const python_rules = new Set(
			violations.filter((item) => item.file().endsWith("service.py")).map((item) => item.rule_id()),
		);
		expect({
			typescript_constants: typescript_rules.has("module-constants-separation"),
			typescript_types: typescript_rules.has("module-types-separation"),
			typescript_protocols: typescript_rules.has("module-protocols-separation"),
			python_constants: python_rules.has("module-constants-separation"),
			python_types: python_rules.has("module-types-separation"),
			python_protocols: python_rules.has("module-protocols-separation"),
		}).toEqual({
			typescript_constants: true,
			typescript_types: true,
			typescript_protocols: true,
			python_constants: true,
			python_types: true,
			python_protocols: true,
		});
	});

	test("reports constants declared inside namespaces", () => {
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
				"namespace-service.ts": [
					"namespace Feature {",
					"  const MAX_LIMIT = 3;",
					"  export function current_limit(): number { return MAX_LIMIT; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "module-constants-separation")).toHaveLength(1);
	});

	test("reports Final constants inside module control flow", () => {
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
				"conditional-service.py": ["from typing import Final", "if True:", "    request_limit: Final[int] = 3"].join(
					"\n",
				),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.filter((item) => item.rule_id() === "module-constants-separation")).toHaveLength(1);
	});
});
