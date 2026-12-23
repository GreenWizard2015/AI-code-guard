import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import "src/core/project-context/lint_project_context_creator";
import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PythonAstCacheConsumerFixture } from "tests/bridge/ts/core/python-ast-cache-consumer-fixture";
import { PythonCacheWorker } from "tests/bridge/ts/core/python-cache-worker";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

describe("Python AST disk cache consumer", () => {
	test("restores Python diagnostics from the disk cache consumer", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const adapters = project_context_adapters;
		const fixture = new PythonAstCacheConsumerFixture(new InMemoryFileIO(), new LintStageTimer(), adapters);
		fixture.warm_cache();
		const parser = new PythonAstData({
			worker: fixture._second_worker,
			analysis_identity: fixture._project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: fixture._project._file_io,
			cache_enabled: true,
			path_adapter: fixture._project._path_adapter,
			crypto_adapter: fixture._project._crypto_adapter,
			unique_token_adapter: fixture._project._unique_token_adapter,
		});
		const restored = parser.batch_ast({
			texts: [fixture._text],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files: [fixture._file],
			repo_root: fixture._root,
		});

		expect(restored).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					source: expect.objectContaining({ parse_issues: [{ line: 0, message: "syntax error" }] }),
				}),
			]),
		);
	});

	test("reuses the warm cache without invoking the worker", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters = adapter_fixture.adapters();
		const adapters = project_context_adapters;
		const fixture = new PythonAstCacheConsumerFixture(new InMemoryFileIO(), new LintStageTimer(), adapters);
		fixture.warm_cache();
		const parser = new PythonAstData({
			worker: fixture._second_worker,
			analysis_identity: fixture._project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: fixture._project._file_io,
			cache_enabled: true,
			path_adapter: fixture._project._path_adapter,
			crypto_adapter: fixture._project._crypto_adapter,
			unique_token_adapter: fixture._project._unique_token_adapter,
		});
		parser.batch_ast({
			texts: [fixture._text],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files: [fixture._file],
			repo_root: fixture._root,
		});
		expect(fixture._second_worker.call_count()).toBe(0);
	});

	test("returns both parsed source files", () => {
		const project = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"python-ast-cache-single-file-change",
		);
		const first_file = project.path("first.py");
		const second_file = project.path("second.py");
		const first_text = "value = 1\n";
		const second_text = "value = 3\n";
		const files = [first_file, second_file];
		const ast_model = new AstModel("python");
		const empty_python_ast = ast_model.empty_ast_file();
		project.write(first_file, first_text);
		project.write(second_file, second_text);
		const parser = new PythonAstData({
			worker: new PythonCacheWorker(empty_python_ast),
			analysis_identity: project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: project._file_io,
			cache_enabled: true,
			path_adapter: project._path_adapter,
			crypto_adapter: project._crypto_adapter,
			unique_token_adapter: project._unique_token_adapter,
		});
		const parsed = parser.batch_ast({
			texts: [first_text, second_text],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files,
			repo_root: project._root,
		});
		expect(parsed.length).toBe(2);
	});

	test("reparses only the changed file", () => {
		const project = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"python-ast-cache-single-file-change",
		);
		const first_file = project.path("first.py");
		const second_file = project.path("second.py");
		const first_text = "value = 1\n";
		const second_text = "value = 3\n";
		const files = [first_file, second_file];
		const ast_model = new AstModel("python");
		const cached_ast = ast_model.empty_ast_file();
		project.cache_for(first_file, first_text, "python", cached_ast, "");
		project.cache_for(second_file, second_text, "python", cached_ast, "");
		const reparsing_worker = new PythonCacheWorker(cached_ast);
		const reparsing_parser = new PythonAstData({
			worker: reparsing_worker,
			analysis_identity: project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: project._file_io,
			cache_enabled: true,
			path_adapter: project._path_adapter,
			crypto_adapter: project._crypto_adapter,
			unique_token_adapter: project._unique_token_adapter,
		});
		const reparsed = reparsing_parser.batch_ast({
			texts: ["value = 2\n", second_text],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files,
			repo_root: project._root,
		});

		expect({
			parsed_source_batches: [...reparsing_worker.parsed_sources()],
			returned_file_count: reparsed.length,
		}).toEqual({ parsed_source_batches: [["value = 2\n"]], returned_file_count: 2 });
	});

	test("returns results for both source files after one file changes", () => {
		const project = new AstDiskCacheFixture(
			new InMemoryFileIO(),
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			"python-ast-cache-single-file-change",
		);
		const first_file = project.path("first.py");
		const second_file = project.path("second.py");
		const first_text = "value = 1\n";
		const second_text = "value = 3\n";
		const files = [first_file, second_file];
		const ast_model = new AstModel("python");
		const cached_ast = ast_model.empty_ast_file();
		project.cache_for(first_file, first_text, "python", cached_ast, "");
		project.cache_for(second_file, second_text, "python", cached_ast, "");
		const reparsing_worker = new PythonCacheWorker(cached_ast);
		const reparsing_parser = new PythonAstData({
			worker: reparsing_worker,
			analysis_identity: project._identity,
			default_stage_timer: new LintStageTimer(),
			split_batch_enabled: true,
			file_io: project._file_io,
			cache_enabled: true,
			path_adapter: project._path_adapter,
			crypto_adapter: project._crypto_adapter,
			unique_token_adapter: project._unique_token_adapter,
		});
		const reparsed = reparsing_parser.batch_ast({
			texts: ["value = 2\n", second_text],
			stage_timer: new LintStageTimer(),
			stage_prefix: "python-bridge",
			files,
			repo_root: project._root,
		});

		expect({
			parsed_source_batches: [...reparsing_worker.parsed_sources()],
			returned_file_count: reparsed.length,
		}).toEqual({ parsed_source_batches: [["value = 2\n"]], returned_file_count: 2 });
	});
});
