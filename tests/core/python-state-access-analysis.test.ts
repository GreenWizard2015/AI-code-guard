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

describe("Python state access analysis", () => {
	test("detects object setattr aliases and direct private member access", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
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
		const count = fixture.with_lint_request(
			lint_configuration,
			{
				"object-setattr-alias.py": [
					"set_attr = object.__setattr__",
					"",
					"def update(value):",
					'    set_attr(value, "name", "updated")',
				].join("\n"),
				"object-setattr-receiver-alias.py": [
					"setattr_owner = object",
					"def update(value):",
					'    setattr_owner.__setattr__(value, "name", "updated")',
				].join("\n"),
				"private.py": [
					"class Sample:",
					"    def __init__(self):",
					"        self._secret = 1",
					"    def read(self):",
					"        return self._secret",
					"    def read_other(self, other):",
					"        return other._secret",
					"sample = Sample()",
					"sample._secret",
					"sample.__class__",
				].join("\n"),
				"private-reflection.py": [
					"import builtins as bi",
					"from builtins import getattr as ga",
					"from builtins import setattr as sa",
					"class Sample:",
					"    def __init__(self):",
					"        self._secret = 1",
					"sample = Sample()",
					'getattr(sample, "_secret")',
					'ga(sample, "_secret")',
					'bi.getattr(sample, "_secret")',
					'setattr(sample, "_secret", 2)',
					'sa(sample, "_secret", 3)',
					'sample.__getattribute__("_secret")',
					'sample.__setattr__("_secret", 4)',
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect(
			count.filter((item) => item.message() === "private class members must not be accessed from outside their class"),
		).toHaveLength(9);
		expect(count.filter((item) => item.message() === "avoid direct object.__setattr__ calls")).toHaveLength(2);
	});

	test("detects private access through lexical aliases, dictionaries, and vars mappings", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const count = fixture
			.with_lint_request(
				fixture.lint_configuration(),
				{
					"private-lexical-alias.py": [
						"class Sample:",
						"    def __init__(self):",
						"        self._secret = 1",
						"def read_secret(sample):",
						'    key = "_secret"',
						"    return getattr(sample, key)",
						"def read_public(sample):",
						'    key = "public"',
						"    return getattr(sample, key)",
					].join("\n"),
					"private-dictionaries.py": [
						"class Sample:",
						"    def __init__(self):",
						"        self._secret = 1",
						"sample = Sample()",
						'sample.__dict__["_secret"]',
						'sample.__dict__["_" + "secret"]',
						'secret_name = "_secret"',
						"sample.__dict__[secret_name]",
						'readers = {"read": getattr}',
						'readers["read"](sample, "_secret")',
					].join("\n"),
					"private-vars.py": [
						"from builtins import vars as object_vars",
						"class Sample:",
						"    def __init__(self):",
						"        self._secret = 1",
						"sample = Sample()",
						'vars(sample)["_secret"]',
						'object_vars(sample)["_secret"]',
						'vars(sample).get("_secret")',
						'object_vars(sample).get("_secret")',
						'vars(sample).pop("_secret")',
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter(
				(item) => item.message() === "private class members must not be accessed from outside their class",
			).length;
		expect(count).toBe(10);
	});
});
