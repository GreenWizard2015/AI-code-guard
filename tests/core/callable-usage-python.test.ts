import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/linting/composition/composition_model";
import "src/analysis/callable_usage/callable_usage";
import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { PYTHON_USAGE_FILES } from "tests/core/constants/callable_usage/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";

describe("Python callable usage diagnostics", () => {
	test("applies production usage rules to functions and methods", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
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
			PYTHON_USAGE_FILES,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const existing_rule_violations = violations.filter(
			(violation) => !violation.rule_id().startsWith("responsibilities"),
		);
		const messages = existing_rule_violations.map((violation) => violation.message());
		expect({
			once: messages.includes(
				'function "once" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
			),
			service_once: messages.includes(
				'method "Service.once" has insufficient production usage (found 1 other production file; candidate for removal/refactor)',
			),
			local_only: messages.some((message) => message.includes('function "local_only"')),
			private_function: messages.some((message) => message.includes('function "_private_function" is used')),
			private_method: messages.some((message) => message.includes('method "Service._private_method" is used')),
			twice: messages.some((message) => message.includes('function "twice" is used')),
			service_twice: messages.some((message) => message.includes('method "Service.twice" is used')),
		}).toEqual({
			once: false,
			service_once: false,
			local_only: false,
			private_function: false,
			private_method: false,
			twice: false,
			service_twice: false,
		});
	});

	test("reports Python callables referenced only from tests", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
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
			{
				"source.py":
					"def read_value() -> int: return 1\nclass Service:\n def read(self) -> int: return 1\n def other(self) -> int: return 2",
				"tests/test_usage.py":
					"from source import Service, read_value\nservice = Service()\nread_value()\nservice.read()",
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		expect({
			test_only_count: violations.filter((violation) => violation.rule_id() === "test-only-usage").length,
			unused_callable_messages: violations
				.filter((violation) => violation.rule_id() === "unused-callable")
				.map((violation) => violation.message()),
		}).toEqual({
			test_only_count: 2,
			unused_callable_messages: [
				'method "Service.other" has insufficient production usage (found 0 other production files; candidate for removal/refactor)',
			],
		});
	});
});
