import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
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
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("callable usage cross-language boundaries", () => {
	test("does not match dynamic Python calls to same-named TypeScript methods", () => {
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
				"source.ts": ["export class DomElement {", "  text() {}", "}"].join("\n"),
				"page.py": ["class Page:", "    def text(self):", '        return ""'].join("\n"),
				"caller.py": ["from page import Page", "", "def read_page(page: Page):", "    return page.text()"].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const messages = violations.map((violation) => violation.message());
		expect(messages).toContain(
			'method "DomElement.text" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
		);
		expect(messages).not.toContain(
			'method "DomElement.text" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
		);
	});
	test("resolves protocol methods through typed container fields", () => {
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
				"source.py": [
					"from typing import Protocol",
					"class RequestHandler(Protocol):",
					"    def handle(self, request): ...",
					"class ConcreteHandler:",
					"    def handle(self, request):",
					"        return None",
				].join("\n"),
				"dispatcher.py": [
					"from source import ConcreteHandler, RequestHandler",
					"class Dispatcher:",
					"    def __init__(self, handlers: tuple[RequestHandler, ...]):",
					"        self.handlers = handlers",
					"    def dispatch(self, request):",
					"        for handler in self.handlers:",
					"            handler.handle(request)",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "ConcreteHandler.handle"'))).toBe(false);
	});
	test("counts dynamic Python field calls as usage of Python methods", () => {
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
				"rules.py": [
					"class RuleSet:",
					"    def issues(self):",
					"        return []",
					"class OtherRuleSet:",
					"    def issues(self):",
					"        return []",
				].join("\n"),
				"runner.py": [
					"from rules import RuleSet",
					"class Runner:",
					"    def __init__(self):",
					"        self.rules = RuleSet()",
					"    def run(self):",
					"        return self.rules.issues()",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		expect(violations.some((violation) => violation.message().includes('method "RuleSet.issues"'))).toBe(false);
	});
});
