import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { DocumentationValidationSession } from "src/core/support/documentation_validation_session";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { DocumentationWorkerSessionProvider } from "tests/core/documentation-worker-session-provider";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("documentation validation worker session lifecycle", () => {
	test("waits for worker cleanup before completing the session", async () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const worker = new DocumentationWorkerSessionProvider();
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const lint_runner = new DocumentationValidationSession(configuration, worker, new NodePathAdapter());
		let result_settled = false;
		const result = lint_runner.with_worker(async () => 17);
		const observed_result = result.then(() => {
			result_settled = true;
		});
		await new Promise<void>((resolve) => setImmediate(resolve));
		const settled_before_close = result_settled;
		worker.finish_cleanup();
		await observed_result;
		expect({ settled_before_close, settled_after_close: result_settled }).toEqual({
			settled_before_close: false,
			settled_after_close: true,
		});
	});

	test("returns the session operation result after worker cleanup", async () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const worker = new DocumentationWorkerSessionProvider();
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const lint_runner = new DocumentationValidationSession(configuration, worker, new NodePathAdapter());
		const result = lint_runner.with_worker(async () => 17);
		worker.finish_cleanup();
		const operation_result = await result;
		expect(operation_result).toBe(17);
	});

	test("awaits worker cleanup before propagating a validation failure", async () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const worker = new DocumentationWorkerSessionProvider();
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const lint_runner = new DocumentationValidationSession(configuration, worker, new NodePathAdapter());
		const failure = new Error("validation sentinel");
		let result_settled = false;
		const result = lint_runner.with_worker(() => Promise.reject(failure));
		const observed = result.then(
			() => ({ original_failure: false }),
			(error: unknown) => {
				result_settled = true;
				return { original_failure: error === failure };
			},
		);
		await new Promise<void>((resolve) => setImmediate(resolve));
		const settled_before_cleanup = result_settled;
		worker.finish_cleanup();
		const outcome = await observed;

		expect({ settled_before_cleanup, original_failure: outcome.original_failure }).toEqual({
			settled_before_cleanup: false,
			original_failure: true,
		});
	});
});
