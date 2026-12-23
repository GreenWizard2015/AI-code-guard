import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ProjectTestTargetImportPaths } from "src/linting/test-target-imports/project_test_target_import_paths";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/core/project-context/lint_project_context_creator";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { TestFixture } from "tests/core/test-fixture";
import { FakeObjectTestFixture } from "tests/linting/test-support/fake_object_test_fixture";

describe("project test target link collection", () => {
	test("returns every resolver-confirmed production file linked by one test file", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const ast_fixture = new FakeObjectTestFixture();
		const request = fixture.fixture_lint_request({
			"src/widget/domain/reader.ts": "export class Reader {}\n",
			"src/widget/domain/writer.ts": "export class Writer {}\n",
			"tests/widget/domain/widget.test.ts": [
				"import { Reader } from '../../../src/widget/domain/reader';",
				"import { Writer } from '../../../src/widget/domain/writer';",
				"new Reader();",
				"new Writer();",
			].join("\n"),
		});
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const execution = configuration.lint_report(request.options, request.mode);
		const resolver = new ProjectTestTargetImportPaths({
			root: request.options.repo_root,
			context: execution.context,
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(new NodePathAdapter()),
			path_adapter: new NodePathAdapter(),
			ast_adapters: ast_fixture.ast_adapters(),
		});
		const links = resolver.test_target_links();

		expect(links).toEqual([
			{
				test_file: "tests/widget/domain/widget.test.ts",
				production_files: ["src/widget/domain/reader.ts", "src/widget/domain/writer.ts"],
			},
		]);
	});

	test("orders test links by canonical test path", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const ast_fixture = new FakeObjectTestFixture();
		const request = fixture.fixture_lint_request({
			"src/widget/domain/reader.ts": "export class Reader {}\n",
			"src/widget/domain/writer.ts": "export class Writer {}\n",
			"tests/widget/domain/z.test.ts": "import { Writer } from '../../../src/widget/domain/writer';\nnew Writer();\n",
			"tests/widget/domain/a.test.ts": "import { Reader } from '../../../src/widget/domain/reader';\nnew Reader();\n",
		});
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const execution = configuration.lint_report(request.options, request.mode);
		const resolver = new ProjectTestTargetImportPaths({
			root: request.options.repo_root,
			context: execution.context,
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(new NodePathAdapter()),
			path_adapter: new NodePathAdapter(),
			ast_adapters: ast_fixture.ast_adapters(),
		});
		const links = resolver.test_target_links();

		expect(links).toEqual([
			{ test_file: "tests/widget/domain/a.test.ts", production_files: ["src/widget/domain/reader.ts"] },
			{ test_file: "tests/widget/domain/z.test.ts", production_files: ["src/widget/domain/writer.ts"] },
		]);
	});

	test("omits tests with only type-only production imports", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const ast_fixture = new FakeObjectTestFixture();
		const request = fixture.fixture_lint_request({
			"src/widget/domain/reader.ts": "export class Reader {}\n",
			"tests/widget/domain/reader.test.ts": [
				"import type { Reader } from '../../../src/widget/domain/reader';",
				"const reader: Reader | undefined = undefined;",
			].join("\n"),
		});
		const configuration = new LintRunConfiguration({
			source_io: new SourceText(),
			file_io: new NodeFileIO(process.cwd()),
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
			worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
			project_context_adapters: project_context_adapters_1,
			reporting_root: PROJECT_ROOT,
		});
		const execution = configuration.lint_report(request.options, request.mode);
		const resolver = new ProjectTestTargetImportPaths({
			root: request.options.repo_root,
			context: execution.context,
			map_cache: new SourceFileMapCache(),
			import_index: new PythonImportFileIndex(new NodePathAdapter()),
			path_adapter: new NodePathAdapter(),
			ast_adapters: ast_fixture.ast_adapters(),
		});
		const links = resolver.test_target_links();

		expect(links).toEqual([]);
	});
});
