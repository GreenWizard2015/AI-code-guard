#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { RULE_DATA_BY_ID } from "constants/constants";
import { CliDocumentationValidation } from "documentation_validation/cli_documentation_validation";
import { DocumentationExampleOutput } from "documentation_validation/sandbox/documentation_example_output";
import { DocumentationExampleSandbox } from "documentation_validation/sandbox/documentation_example_sandbox";
import { DocumentationAssertAdapter } from "documentation_validation/sandbox/typescript/execution/documentation_assert_adapter";
import { TypeScriptExampleVmAdapter } from "documentation_validation/sandbox/typescript/execution/modules/type_script_example_vm_adapter";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { DocumentationValidationSession } from "src/core/support/documentation_validation_session";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";

(async function run_cli(): Promise<void> {
	const node_process_adapter = new NodeRuntimeAdapter();
	const node_path_adapter = new NodePathAdapter();
	const node_platform_adapter = new NodePlatformAdapter();
	const command_file_path = node_platform_adapter.file_path(import.meta.url);
	const command_directory = node_path_adapter.dirname(command_file_path);
	const project_root = node_path_adapter.resolve(command_directory, "..");
	const requested_arguments = node_process_adapter.arguments().slice(2);
	if (requested_arguments.includes("--help")) {
		const help_lines = [
			"Usage: pnpm validate:rule-docs [rule-id ...]",
			"Options:",
			"  --help       Show this help",
			"  --list-rules Show registered rule ids",
		];
		node_process_adapter.stdout_write(`${help_lines.join("\n")}\n`);
		return;
	}
	if (requested_arguments.includes("--list-rules")) {
		const rule_ids = [...RULE_DATA_BY_ID.keys()];
		rule_ids.sort();
		node_process_adapter.stdout_write(`${rule_ids.join("\n")}\n`);
		return;
	}
	const ast_factory = new TypeScriptAstAdapters();
	const typescript_ast_adapters = ast_factory.dependencies();
	const sandbox = new DocumentationExampleSandbox(
		spawnSync,
		new DocumentationExampleOutput(),
		typescript_ast_adapters,
		new TypeScriptExampleVmAdapter(),
		new DocumentationAssertAdapter(),
	);
	const source_text = new SourceText();
	const file_io = new NodeFileIO(project_root);
	const configuration = new LintRunConfiguration({
		source_io: source_text,
		file_io: file_io,
		ts_source_cache: new TypeScriptSourceFileCache(),
		python_import_index: new PythonImportFileIndex(node_path_adapter),
		worker_url_paths: new WorkerUrlPaths(typescript_ast_adapters.typescript),
		project_context_adapters: {
			node_path_adapter,
			node_crypto_adapter: new NodeCryptoAdapter(),
			unique_token_adapter: new NodeCryptoAdapter(),
			typescript_ast_adapters,
			traversal_adapter: typescript_ast_adapters.compiler.traversal,
			node_runtime_adapter: node_process_adapter,
		},
		reporting_root: project_root,
	});
	const session = new DocumentationValidationSession(configuration, configuration, node_path_adapter);
	const rule_ids = [...RULE_DATA_BY_ID.keys()];
	const validation = new CliDocumentationValidation({
		root: project_root,
		rule_ids,
		lint_runner: session,
		executor: sandbox,
		source_io: source_text,
		path_adapter: node_path_adapter,
	});
	const status = await validation.run(requested_arguments);
	node_process_adapter.terminate(status);
})();
