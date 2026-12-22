import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { spawnSync } from "node:child_process";
import { describe, expect, test } from "@jest/globals";
import { CliDocumentationValidation } from "documentation_validation/cli_documentation_validation";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import { TYPESCRIPT_SANDBOX_EXAMPLE } from "tests/documentation_validation/constants";
import { DocumentationExampleSandboxFixture } from "tests/documentation_validation/sandbox/documentation_example_sandbox_fixture";

import type { DocumentationExampleLintContract } from "documentation_validation/types";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TYPESCRIPT_TEMPLATE_RUN_MARKDOWN } from "tests/documentation_validation/constants";
import { DocumentationProjectFixture } from "tests/documentation_validation/documentation_project_fixture";

describe("TypeScript documentation template handling", () => {
	test("[local-process] expands templates before executing source files", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const project_context_adapters = project_context_adapters_1;
		const fixture = new DocumentationProjectFixture("/virtual/template-run", {
			"docs/rules/typescript/empty-error-handler.md": TYPESCRIPT_TEMPLATE_RUN_MARKDOWN,
		});
		fixture.initialize_sources(project_context_adapters.node_path_adapter);
		const lint_runner: DocumentationExampleLintContract = {
			lint: () => [],
			with_worker: async (operation) => await operation(),
		};
		const executor = sandbox_fixture.create(spawnSync, new DocumentationExampleOutput(), project_context_adapters);
		const validation_runner = new CliDocumentationValidation(
			{
				root: fixture._root,
				rule_ids: ["empty-error-handler"],
				lint_runner,
				executor,
				source_io: fixture._source_io,
				path_adapter: project_context_adapters.node_path_adapter,
			},
		);
		const validation = validation_runner.validate([]);
		const good_results = validation.results.filter(({ example }) => example.kind === "Good");

		expect({
			passed: good_results.map(({ passed }) => passed),
		}).toEqual({ passed: [true] });
	});
	test("[local-process] captures output from generated TypeScript source", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters());
		const project_context_adapters = adapter_fixture.adapters();
		const sandbox_fixture = new DocumentationExampleSandboxFixture(
			new TypeScriptExampleVmAdapter(),
			new DocumentationAssertAdapter(),
		);
		const executor = sandbox_fixture.create(
			spawnSync,
			new DocumentationExampleOutput(),
			project_context_adapters,
		);
		const execution = executor.capture_output(TYPESCRIPT_SANDBOX_EXAMPLE);

		expect(execution).toEqual({ stdout: "ready\n", exit_code: 0 });
	});
});
