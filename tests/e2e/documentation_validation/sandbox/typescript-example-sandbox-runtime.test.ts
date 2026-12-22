import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "@jest/globals";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { DocumentationExampleSandboxFixture } from "tests/documentation_validation/sandbox/documentation_example_sandbox_fixture";

import { TYPESCRIPT_SANDBOX_EXAMPLE } from "tests/documentation_validation/constants";

describe("TypeScript documentation example runtime", () => {
	test("[local-process] executes in-memory TypeScript modules and captures their output", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const sandbox = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output(TYPESCRIPT_SANDBOX_EXAMPLE);

		expect(result).toEqual({ stdout: "ready\n", exit_code: 0 });
	});

	test("[local-process] executes a static prototype assignment on a locally declared class", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const sandbox = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output({
			...TYPESCRIPT_SANDBOX_EXAMPLE,
			source_files: [
				{
					path: "src/user.ts",
					text: 'export class User {} User.prototype.status = function (): string { return "ready"; }; User.prototype.report = function (): void { console.log(this.status()); };',
				},
				{
					path: "cli.ts",
					text: 'import { User } from "src/user"; (function () { new User().report(); })();',
				},
			],
		});

		expect(result).toEqual({ stdout: "ready\n", exit_code: 0 });
	});

	test("[local-process] executes safe Object.prototype methods and bound callbacks", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const sandbox = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output({
			...TYPESCRIPT_SANDBOX_EXAMPLE,
			source_files: [
				{
					path: "src/value_label.ts",
					text: [
						"export class ValueLabel { public label(value: string): string { return Object.prototype.toString.call(value); }",
						'public owns_value(value: object): boolean { return Object.prototype.hasOwnProperty.call(value, "ready"); }',
						'public report(): void { const callback = this.label.bind(this); console.log(`${callback("ready")} ${this.owns_value({ ready: true })}`); } }',
					].join(" "),
				},
				{
					path: "cli.ts",
					text: 'import { ValueLabel } from "src/value_label"; (function () { new ValueLabel().report(); })();',
				},
			],
		});

		expect(result).toEqual({ stdout: "[object String] true\n", exit_code: 0 });
	});

	test("[local-process] runs test files from an example before validating its CLI output", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const sandbox = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output({
			...TYPESCRIPT_SANDBOX_EXAMPLE,
			source_files: [
				{
					path: "domain/status.ts",
					text: 'export class Status { public label(): string { return "ready"; } public report(): void { console.log(this.label()); } }',
				},
				{
					path: "tests/domain/status.test.ts",
					text: 'import { Status } from "../../domain/status"; describe("Status", () => { test("returns its label", async () => { const label = await Promise.resolve(new Status().label()); expect(label).toBe("ready"); }); });',
				},
				{
					path: "cli.ts",
					text: 'import { Status } from "./domain/status"; (function () { new Status().report(); })();',
				},
			],
		});

		expect(result).toEqual({ stdout: "ready\n", exit_code: 0 });
	});

	test("[local-process] executes Jest assertions on an instance method in example tests", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const sandbox = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const result = sandbox.capture_output({
			...TYPESCRIPT_SANDBOX_EXAMPLE,
			source_files: [
				{
					path: "src/status.ts",
					text: 'export class Status { public normalized(): string { return "ready"; } public report(): void { console.log(this.normalized()); } }',
				},
				{
					path: "tests/status.test.ts",
					text: 'import { Status } from "../../src/status"; test("exposes its normalized method", () => { const status = new Status(); expect(status.normalized).toBeDefined(); });',
				},
				{
					path: "cli.ts",
					text: 'import { Status } from "src/status"; (function () { new Status().report(); })();',
				},
			],
		});

		expect(result).toEqual({ stdout: "ready\n", exit_code: 0 });
	});
});
