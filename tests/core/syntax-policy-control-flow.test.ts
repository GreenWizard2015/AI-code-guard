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
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("cross-language conditional execution policy", () => {
	test.each([
		{
			name: "conditional expressions and call arguments",
			files: {
				"conditional.ts": [
					'const label = ready ? "yes" : "no";',
					"ready && submit();",
					"ready || recover();",
					"const state = left && right;",
					"const wrapped = (ready && load());",
					"const callback = ready && (() => submit());",
					"const created = value ?? create();",
				].join("\n"),
				"conditional.py": [
					'label = "yes" if ready else "no"',
					"ready and submit()",
					"ready or recover()",
					"state = left and right",
					"callback = ready and (lambda: submit())",
				].join("\n"),
				"call-argument.ts": "consume(value ?? fallback());",
				"nested-call-argument.ts": "report(enabled && run());",
				"returned-object-property.ts": [
					"function build(enabled: boolean, run: () => string): { result: string } {",
					"return { result: enabled && run() };",
					"}",
				].join("\n"),
				"conditional-containers.py": [
					"def fallback() -> str:",
					'    return "fallback"',
					"def consume(value: str) -> None:",
					"    pass",
					"ready = True",
					"consume(ready and fallback())",
					"callback = lambda value: value and fallback()",
				].join("\n"),
			},
			expected: {
				conditional_locations:
					"call-argument.ts:1\nconditional-containers.py:6\nconditional-containers.py:7\nconditional.py:2\nconditional.py:3\nconditional.py:5\nconditional.ts:2\nconditional.ts:3\nconditional.ts:5\nconditional.ts:6\nconditional.ts:7\nnested-call-argument.ts:1\nreturned-object-property.ts:2",
				control_flow_locations: "",
				boolean_identity_locations: "",
				membership_locations: "",
				logical_assignment_locations: "",
				ternary_count: 0,
			},
		},
		{
			name: "conditional control-flow positions",
			files: {
				"control-flow-conditions.ts": [
					"if (ready && load()) {}",
					"while (ready && load()) {}",
					"for (; ready && load();) {}",
				].join("\n"),
				"conditional-spread.ts": [
					"declare const enabled: boolean;",
					"declare function run(): object;",
					"void { ...(enabled && run()) };",
				].join("\n"),
			},
			expected: {
				conditional_locations:
					"conditional-spread.ts:3\ncontrol-flow-conditions.ts:1\ncontrol-flow-conditions.ts:2\ncontrol-flow-conditions.ts:3",
				control_flow_locations:
					"conditional-spread.ts:3\ncontrol-flow-conditions.ts:1\ncontrol-flow-conditions.ts:2\ncontrol-flow-conditions.ts:3",
				boolean_identity_locations: "",
				membership_locations: "",
				logical_assignment_locations: "",
				ternary_count: 0,
			},
		},
		{
			name: "boolean identity and membership rules",
			files: {
				"boolean-identity.ts": [
					"function is_ready(value: boolean): boolean {",
					"\tif (value === true) { return true; }",
					"\tif (value == false) { return false; }",
					"\treturn value;",
					"}",
				].join("\n"),
				"membership-positions.ts": [
					"declare const member_name: string;",
					"declare const record: object;",
					"const first = member_name in record;",
					"while (member_name in record) {}",
				].join("\n"),
			},
			expected: {
				conditional_locations: "",
				control_flow_locations: "",
				boolean_identity_locations: "boolean-identity.ts:2\nboolean-identity.ts:3",
				membership_locations: "membership-positions.ts:3\nmembership-positions.ts:4",
				logical_assignment_locations: "",
				ternary_count: 0,
			},
		},
		{
			name: "logical assignment operators",
			files: {
				"dispatch.ts": [
					"let value: string | undefined;",
					"value ??= create_value();",
					"let enabled = false;",
					"enabled ||= is_enabled();",
					"enabled &&= is_enabled();",
				].join("\n"),
			},
			expected: {
				conditional_locations: "",
				control_flow_locations: "",
				boolean_identity_locations: "",
				membership_locations: "",
				logical_assignment_locations: "dispatch.ts:2\ndispatch.ts:4\ndispatch.ts:5",
				ternary_count: 0,
			},
		},
	])("reports $name", ({ files, expected }) => {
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
				reporting_root: process.cwd(),
			}),
			files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const conditional_findings = violations.filter((item) => item.rule_id() === "conditional-execution");
		const conditional_locations = conditional_findings.map((item) => `${item.file()}:${item.line()}`).sort();
		const logical_assignment_locations = violations
			.filter((item) => item.message() === "avoid logical assignment operators")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		const ternary_locations = violations
			.filter((item) => item.message() === "avoid ternary expressions")
			.map((item) => `${item.file()}:${item.line()}`);
		const conditional_control_flow = conditional_findings
			.filter((item) => item.file() === "control-flow-conditions.ts" || item.file() === "conditional-spread.ts")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		const boolean_identity = violations
			.filter((item) => item.rule_id() === "pointless-boolean-operation")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		const membership = violations
			.filter((item) => item.rule_id() === "typescript-in-operator")
			.map((item) => `${item.file()}:${item.line()}`)
			.sort();
		expect({
			conditional_locations: conditional_locations.join("\n"),
			control_flow_locations: conditional_control_flow.join("\n"),
			boolean_identity_locations: boolean_identity.join("\n"),
			membership_locations: membership.join("\n"),
			logical_assignment_locations: logical_assignment_locations.join("\n"),
			ternary_count: ternary_locations.length,
		}).toEqual(expected);
	});

	test("allows boolean short-circuit conditions and standalone logical expressions", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const allowed_syntax_files = {
			"standalone.ts": "true && false;\ntrue || false;",
			"standalone.py": "True and False\nTrue or False",
			"boolean-conditions.ts": [
				"const left: boolean = true;",
				"const right = 1 < 2;",
				"const first = left && right;",
				"const second = (left || right) && !left;",
			].join("\n"),
			"boolean-calls.ts": [
				"function is_ready(): boolean { return true; }",
				"class State { public is_open(): boolean { return true; } }",
				"const state = new State();",
				"const first = is_ready() || state.is_open();",
			].join("\n"),
		};
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: process.cwd(),
			}),
			allowed_syntax_files,
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const allowed_files = Object.keys(allowed_syntax_files);
		const unexpected = violations
			.filter((item) => item.message() === "avoid conditional execution operators")
			.filter((item) => allowed_files.includes(item.file()))
			.map((item) => `${item.file()}:${item.line()}`);

		expect({ allowed_files: allowed_files.length, unexpected }).toEqual({ allowed_files: 4, unexpected: [] });
	});
});
