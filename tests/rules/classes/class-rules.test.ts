import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ProjectSourcePython } from "src/core/project-source/project_source_python";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { ViolationContract } from "src/reporting_protocols";
import { ClassRules } from "src/rules/classes/class_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("coding-lint class rules", () => {
	test("reports multiple Python top-level classes", () => {
		const class_rules = new ClassRules(
			{
				root: "",
				files: new Set(),
				resolver: new ProjectSourcePython("", new PythonImportFileIndex(new NodePathAdapter())),
			},
			new NodePathAdapter(),
		);
		const violations: ViolationContract[] = [];
		class_rules.append_python_classes({
			violations,
			file: "models.py",
			lines: ["class First:", "    pass", "", "class Second:", "    pass"],
			parsed_indexes: [0, 3],
			has_module_functions: false,
			has_implementation_classes: true,
			test_file: false,
			type_declarations: [],
		});
		const class_violations = violations.filter((violation) => violation.rule_id() === "top-level-classes");
		expect(class_violations.map((violation) => violation.line())).toEqual([4]);
	});

	test("excludes exception classes from implementation class grouping", () => {
		const class_rules = new ClassRules(
			{
				root: "",
				files: new Set(),
				resolver: new ProjectSourcePython("", new PythonImportFileIndex(new NodePathAdapter())),
			},
			new NodePathAdapter(),
		);
		const violations: ViolationContract[] = [];
		class_rules.append_python_classes({
			violations,
			file: "models.py",
			lines: ["class DomainError(Exception):", "class Service:"],
			parsed_indexes: [0, 1],
			has_module_functions: false,
			has_implementation_classes: true,
			test_file: false,
			type_declarations: [],
		});

		expect(violations.map((violation) => violation.rule_id())).toEqual(["exception-grouping"]);
	});

	test("reports nested Python classes at their source lines", () => {
		const class_rules = new ClassRules(
			{
				root: "",
				files: new Set(),
				resolver: new ProjectSourcePython("", new PythonImportFileIndex(new NodePathAdapter())),
			},
			new NodePathAdapter(),
		);
		const violations: ViolationContract[] = [];
		class_rules.append_python_classes({
			violations,
			file: "models.py",
			lines: ["class Container:", "    class Nested:", "        pass"],
			parsed_indexes: [0],
			has_module_functions: false,
			has_implementation_classes: true,
			test_file: false,
			type_declarations: [],
		});

		const nested_class_lines = violations
			.filter((violation) => violation.rule_id() === "nested-class")
			.map((violation) => violation.line());
		expect(nested_class_lines).toEqual([2]);
	});

	test("reports multiple TypeScript top-level classes", () => {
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
			{ "tests/models.test.ts": "export class First {}\nclass Second {}" },
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(violations.map((violation) => violation.rule_id())).toContain("top-level-classes");
	});

	test("reports type and class separation diagnostics in test files for both languages", () => {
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
				"tests/test_models.py": [
					"from typing import TypeAlias",
					"ModelOptions: TypeAlias = dict[str, str]",
					"class FirstTest:",
					"    pass",
					"class SecondTest:",
					"    pass",
				].join("\n"),
				"tests/models.test.ts": [
					"type ModelOptions = { name: string };",
					"class FirstTest {}",
					"class SecondTest {}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const relevant = violations
			.filter((violation) => ["module-types-separation", "top-level-classes"].includes(violation.rule_id()))
			.map((violation) => [violation.file(), violation.rule_id()])
			.sort((left, right) => `${left[0]}:${left[1]}`.localeCompare(`${right[0]}:${right[1]}`));

		const by_file = {
			typescript: relevant.filter(([file]) => file === "tests/models.test.ts").map(([, rule]) => rule),
			python: relevant.filter(([file]) => file === "tests/test_models.py").map(([, rule]) => rule),
		};
		expect(by_file).toEqual({
			typescript: ["module-types-separation", "top-level-classes"],
			python: ["module-types-separation", "top-level-classes"],
		});
	});

	test("reports imported functions assigned as Python class fields", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture._project_source.with_in_memory_project(
			{
				"helper.py": "def execute():\n    return 1\n\nVALUE = 1\n",
				"model.py": "from .helper import execute, VALUE\n\nclass Service:\n    run = execute\n    value = VALUE\n",
			},
			({ root, context, files }) => {
				const class_rules = new ClassRules(
					{
						root,
						files: new Set(files),
						resolver: new ProjectSourcePython(root, new PythonImportFileIndex(new NodePathAdapter())),
					},
					new NodePathAdapter(),
				);
				return class_rules.python_context_fields(
					{ files: [...files], repo_root: root },
					context,
					new LintStageTimer(),
					root,
				);
			},
			new Map(),
		);
		expect({
			count: violations.length,
			messages: violations.map((violation) => violation.message().includes("run")),
			lines: violations.map((violation) => violation.line()),
		}).toEqual({ count: 1, messages: [true], lines: [4] });
	});
});
