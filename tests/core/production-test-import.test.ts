import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { ProductionTestImportAnalyzer } from "src/rules/architecture/production_test_import_analyzer";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("production test import lint", () => {
	test("reports TypeScript production imports and allows tests to import production", () => {
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			fixture.lint_configuration(),
			{
				"src/consumer.ts": "import { helper } from '../tests/support/helper'; helper();",
				"tests/support/helper.ts": "export const helper = (): void => {};",
				"src/require-consumer.ts": "import helper = require('../tests/support/equal-helper'); helper.run();",
				"tests/support/equal-helper.ts": "export const helper = { run: (): void => {} };",
				"src/service.ts": "export const service = (): void => {};",
				"tests/service.test.ts": "import { service } from '../src/service'; service();",
			},
			(configuration, options, mode) => configuration.lint_report(options, mode).report.violations,
		);
		const production_imports = violations
			.filter((violation) => violation.rule_id() === "production-test-import")
			.map((violation) => ({
				file: violation.file(),
				rule_id: violation.rule_id(),
				message: violation.message(),
			}))
			.sort((left, right) => left.file.localeCompare(right.file));

		expect({
			production_imports,
			test_to_production_reported: violations.some(
				(violation) => violation.rule_id() === "production-test-import" && violation.file() === "tests/service.test.ts",
			),
		}).toEqual({
			production_imports: [
				{
					file: "src/consumer.ts",
					rule_id: "production-test-import",
					message: "production file imports test file tests/support/helper.ts",
				},
				{
					file: "src/require-consumer.ts",
					rule_id: "production-test-import",
					message: "production file imports test file tests/support/equal-helper.ts",
				},
			],
			test_to_production_reported: false,
		});
	});

	test("reports Python production imports of test modules and submodules", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const file_io = new NodeFileIO(process.cwd());
		const project_context_adapters = project_context_adapters_1;
		const context_factory = new LintProjectContextCreator({
			node_runtime_adapter: new NodeRuntimeAdapter(),
			project_context_adapters,
			type_node_adapter: project_context_adapters.typescript_ast_adapters.module_analysis.type_nodes,
			python_ast_parser: test_fixture.python_ast_data(),
			analysis_identity: new ProjectAnalysisIdentity(
				file_io,
				new NodeCryptoAdapter(),
				new NodePathAdapter(),
				PROJECT_ROOT,
			),
			source_io: new SourceText(),
			file_io,
			ts_source_cache: new TypeScriptSourceFileCache(),
			map_cache: new SourceFileMapCache(),
			registry_constructor: TypeScriptAstNodeObserverRegistry,
		});
		const value = test_fixture.fixture({
			"src/service.py": "from tests.support.helper import helper\nhelper()\n",
			"src/submodule_service.py": "from tests.support import helper\nhelper.run()\n",
			"tests/support/__init__.py": "",
			"tests/support/helper.py": "def helper() -> None:\n    pass\n\ndef run() -> None:\n    pass\n",
		});
		const context = context_factory.lint_context(
			context_factory.snapshot({
				repo_root: value.root,
				project_files: value.paths,
				ignore_files: [],
				stage_timer: new LintStageTimer(),
				source_texts: value.source_texts,
				in_memory: true,
				configuration_snapshot_complete: false,
			}),
		);
		const analyzer = new ProductionTestImportAnalyzer(
			test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>()),
		);
		const python_imports = analyzer
			.language_violations("python")
			.filter((violation) => violation.rule_id() === "production-test-import")
			.map((violation) => `${violation.file()}:${violation.line()}`)
			.sort();

		expect(python_imports).toEqual(["src/service.py:1", "src/submodule_service.py:1"]);
	});
});
