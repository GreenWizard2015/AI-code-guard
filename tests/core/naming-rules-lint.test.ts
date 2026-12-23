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
import {
	EXTERNAL_NAME_FILES,
	IGNORED_EXTERNAL_NAMES,
	PYTHON_ALIAS_FILES,
	REPORTED_PROJECT_NAMES,
	TYPESCRIPT_DECLARATION_FILES,
} from "tests/core/constants/callable_usage/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("naming rules integration", () => {
	test("applies method naming to AdapterProtocol methods and ordinary methods", () => {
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
				"adapter-names.ts": [
					'import ts from "typescript";',
					"interface TypeScriptAstLoopStatementAdapterProtocol {",
					"  is_for_in_statement(node: ts.Node): node is ts.ForInStatement;",
					"  is_iteration_statement(node: ts.Node, look_in_labeled_statements: false): node is ts.IterationStatement;",
					"}",
					"class TypeScriptAstLoopStatementAdapter implements TypeScriptAstLoopStatementAdapterProtocol {",
					"  public is_for_in_statement(node: ts.Node): node is ts.ForInStatement { return ts.isForInStatement(node); }",
					"  public is_iteration_statement(node: ts.Node, look_in_labeled_statements: false): node is ts.IterationStatement { return ts.isIterationStatement(node, look_in_labeled_statements); }",
					"}",
					"class OrdinaryReader {",
					"  is_for_in_statement(node: string): boolean { return node.length > 0; }",
					"}",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);

		const naming_locations = new Set(
			violations.filter((item) => item.rule_id() === "naming").map((item) => `${item.file()}:${item.line()}`),
		);
		expect({
			protocol_signature: naming_locations.has("adapter-names.ts:3"),
			protocol_implementation: naming_locations.has("adapter-names.ts:7"),
			ordinary_method: naming_locations.has("adapter-names.ts:11"),
		}).toEqual({
			protocol_signature: true,
			protocol_implementation: true,
			ordinary_method: true,
		});
	});

	test("validates TypeScript symbols, properties, methods, and external names", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const source_file_key = "source.ts";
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
				"underscores.ts": [
					"function _module_helper() { return 1; }",
					"class Service {",
					"  _public_helper() { return 1; }",
					"  private _private_helper() { return 1; }",
					"}",
					"const _ = 1; const __ = 2; const _constant = 1; let _variable = 1;",
					"function _module_function(_parameter: string) { return _parameter; }",
					"class Names { _field = 1; private _private_method() { return 1; } protected _protected_method() { return 1; } public _public_method() { return 1; } }",
				].join("\n"),
				"words.ts": [
					"const VALID_NAME = 1; const module_name = 1; const storeFailedTaskResult = () => VALID_NAME;",
					"function four_word_function_name() { return VALID_NAME; } function valid_function() { return VALID_NAME; }",
					"class Sample { method_with_local_constant() { const local_name = 1; return local_name; } storeFailedTaskResult = 1; storeFailedTaskResult() { return VALID_NAME; } }",
				].join("\n"),
				"type-fields.ts": [
					"type InputShape = { fileName: string; projectClassNames?: ReadonlySet<string>; };",
					"type RequestData = { _request_id: string; };",
					"interface ResponseContract { _result: string; }",
					"class RequestState { private _state = ''; }",
				].join("\n"),
				"records.ts":
					"export type PythonLintInput = { file_name: string; text: string; project_class_names?: ReadonlySet<string>; project_protocol_names?: ReadonlySet<string>; project_type_names?: ReadonlySet<string>; normalized_ast?: object; }; export type LintSourceRecordData = { absolutePath: string; relativePath: string; fileName: string; text: string; language: string; typescriptAst?: object; normalizedAst: object; };",
				"tests/source.test.ts": "function storeFailedTaskResultWithExtraWords() { return 1; }",
				"methods.ts": [
					"declare const facebook_module: { sendAndReceive: (value: unknown) => unknown };",
					'facebook_module.sendAndReceive({ externalId: "message" });',
					"interface NavigationPort { get_stale_input(): HTMLElement | null; getStaleComposerInput(): HTMLElement | null; }",
					"class ExternalHandler extends HttpHandler { veryLongExternalHandlerMethodName() { return 1; } }",
					"class ProjectHandler {} class DerivedHandler extends ProjectHandler { veryLongProjectMethodName() { return 1; } }",
				].join("\n"),
				"external-runtime.ts": EXTERNAL_NAME_FILES[source_file_key],
				"declarations.ts": TYPESCRIPT_DECLARATION_FILES[source_file_key],
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((violation) => violation.message());
		const type_field_messages = violations
			.filter((violation) => violation.file() === "type-fields.ts" && violation.rule_id() === "naming-private")
			.map((violation) => violation.message());

		expect({
			expected_message_presence: {
				constant_leading_underscore: messages.includes('constant "_constant" must not use a leading underscore'),
				variable_leading_underscore: messages.includes('variable "_variable" must not use a leading underscore'),
				module_function_leading_underscore: messages.includes(
					'module function "_module_function" must not use a leading underscore',
				),
				protected_method_leading_underscore: messages.includes(
					'protected method "_protected_method" must not use a leading underscore',
				),
				public_method_leading_underscore: messages.includes(
					'public method "_public_method" must not use a leading underscore',
				),
				long_function_name: messages.includes(
					'function "four_word_function_name" must use snake_case and has too many words (found 4)',
				),
				constant_case: messages.includes('module-level constant "module_name" must use UPPER_SNAKE_CASE'),
				field_case: messages.includes('field "projectClassNames" must use snake_case and has too many words (found 3)'),
				method_case: messages.includes(
					'method "getStaleComposerInput" must use snake_case and has too many words (found 4)',
				),
				type_case: messages.includes('type "invalid_type" must use PascalCase without underscores'),
				interface_leading_underscore: messages.includes('type "_InvalidInterface" must not use a leading underscore'),
			},
			type_field_messages,
			class_private_field_reported: type_field_messages.some((message) => message.includes("_state")),
			private_method_reported: messages.some((message) => message.includes("_private_method")),
			long_test_symbol_reported: messages.some((message) => message.includes("storeFailedTaskResultWithExtraWords")),
			ignored_external_names_reported: IGNORED_EXTERNAL_NAMES.some((name) =>
				messages.some((message) => message.includes(`"${name}"`)),
			),
			reported_project_names_present: REPORTED_PROJECT_NAMES.every((name) =>
				messages.some((message) => message.includes(`"${name}"`)),
			),
		}).toEqual({
			expected_message_presence: {
				constant_leading_underscore: messages.includes('constant "_constant" must not use a leading underscore'),
				variable_leading_underscore: messages.includes('variable "_variable" must not use a leading underscore'),
				module_function_leading_underscore: messages.includes(
					'module function "_module_function" must not use a leading underscore',
				),
				protected_method_leading_underscore: messages.includes(
					'protected method "_protected_method" must not use a leading underscore',
				),
				public_method_leading_underscore: messages.includes(
					'public method "_public_method" must not use a leading underscore',
				),
				long_function_name: messages.includes(
					'function "four_word_function_name" must use snake_case and has too many words (found 4)',
				),
				constant_case: messages.includes('module-level constant "module_name" must use UPPER_SNAKE_CASE'),
				field_case: messages.includes('field "projectClassNames" must use snake_case and has too many words (found 3)'),
				method_case: messages.includes(
					'method "getStaleComposerInput" must use snake_case and has too many words (found 4)',
				),
				type_case: messages.includes('type "invalid_type" must use PascalCase without underscores'),
				interface_leading_underscore: messages.includes('type "_InvalidInterface" must not use a leading underscore'),
			},
			type_field_messages: [
				'field "_request_id" must not use a leading underscore',
				'field "_result" must not use a leading underscore',
			],
			class_private_field_reported: false,
			private_method_reported: false,
			long_test_symbol_reported: false,
			ignored_external_names_reported: false,
			reported_project_names_present: true,
		});
	});

	test("applies Python leading-underscore, TypeAlias, and __all__ naming rules", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const source_file_key = "source.py";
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
				"symbols.py": [
					"_constant = 1",
					"_ = 2",
					"__ = 3",
					"class Service:",
					"    _field = 1",
					"    def _private_method(self) -> None:",
					"        return None",
					"    def __init__(self) -> None:",
					"        return None",
					"from typing import TypeAlias",
					PYTHON_ALIAS_FILES[source_file_key],
					"",
				].join("\n"),
				"exports.py": '__all__ = ["PublicService"]',
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const messages = violations.map((violation) => violation.message());
		const export_name_violations = violations
			.filter((violation) => violation.file() === "exports.py" && violation.rule_id() === "naming-private")
			.map((violation) => `${violation.file()}:${violation.line()}: ${violation.message()}`);

		expect({
			expected_message_presence: {
				variable_leading_underscore: messages.includes('variable "_constant" must not use a leading underscore'),
				valid_alias_case: messages.includes('type alias "valid_alias" must use PascalCase without underscores'),
				private_alias_leading_underscore: messages.includes(
					'type_alias "_PrivateAlias" must not use a leading underscore',
				),
			},
			export_name_violations,
			field_reported: messages.includes('field "_field" must use snake_case and has too many words (found 1)'),
			magic_method_reported: messages.includes('public method "__init__" must not use a leading underscore'),
		}).toEqual({
			expected_message_presence: {
				variable_leading_underscore: messages.includes('variable "_constant" must not use a leading underscore'),
				valid_alias_case: messages.includes('type alias "valid_alias" must use PascalCase without underscores'),
				private_alias_leading_underscore: messages.includes(
					'type_alias "_PrivateAlias" must not use a leading underscore',
				),
			},
			export_name_violations: [],
			field_reported: false,
			magic_method_reported: false,
		});
	});
});
