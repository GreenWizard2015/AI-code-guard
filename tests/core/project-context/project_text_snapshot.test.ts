import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import "src/core/project-context/lint_project_context_creator";

import { describe, expect, test } from "@jest/globals";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { LintProjectContextCreator } from "src/core/project-context/lint_project_context_creator";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { NodeFileIO } from "src/io/node_file_io";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { PROJECT_ROOT } from "tests/core/constants";
import { ProjectTextSnapshotScenario } from "tests/core/project-context/project_text_snapshot_scenario";

describe("project text snapshots", () => {
	test("builds a project context from the injected IOContract contract without disk files", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const file = "/virtual/project/src/main.ts";
		const adapters = project_context_adapters_1;
		const source_io = new InMemoryProjectSourceIO(
			new Map([[file, "export const value = 1;\n"]]),
			adapters.node_path_adapter,
		);
		const bridge = new PythonAstBridge({
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: adapters.node_path_adapter,
			crypto_adapter: adapters.node_crypto_adapter,
			unique_token_adapter: adapters.unique_token_adapter,
		});
		let source_text = "";
		try {
			const context_factory = new LintProjectContextCreator({
				node_runtime_adapter: new NodeRuntimeAdapter(),
				project_context_adapters: adapters,
				type_node_adapter: adapters.typescript_ast_adapters.module_analysis.type_nodes,
				python_ast_parser: new PythonAstData(bridge.options(new LintStageTimer())),
				analysis_identity: new ProjectAnalysisIdentity(
					new NodeFileIO(process.cwd()),
					new NodeCryptoAdapter(),
					new NodePathAdapter(),
					PROJECT_ROOT,
				),
				source_io,
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				map_cache: new SourceFileMapCache(),
				registry_constructor: TypeScriptAstNodeObserverRegistry,
			});
			const context = context_factory.lint_context(
				context_factory.snapshot({
					repo_root: "/virtual/project",
					project_files: [file],
					ignore_files: [],
					stage_timer: new LintStageTimer(),
					source_texts: new Map(),
					in_memory: true,
					configuration_snapshot_complete: false,
				}),
			);
			source_text = context.source_record(file).text;
		} finally {
			bridge._worker.close();
		}
		expect(source_text).toBe("export const value = 1;\n");
	});

	test("fills missing entries in a partial source overlay from the source provider", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const root = "/virtual/partial-source-overlay";
		const selected_file = `${root}/src/selected.ts`;
		const missing_file = `${root}/src/missing.ts`;
		const source_io = new InMemoryProjectSourceIO(
			new Map([
				[selected_file, "export const selected = 1;\n"],
				[missing_file, "export const recovered = 2;\n"],
			]),
			adapters.node_path_adapter,
		);
		const file_io = new NodeFileIO(process.cwd());
		const bridge = new PythonAstBridge({
			process_launcher: new DisabledPythonAstProcessLauncher(),
			reporting_root: PROJECT_ROOT,
			node_runtime_adapter: new NodeRuntimeAdapter(),
			path_adapter: adapters.node_path_adapter,
			crypto_adapter: adapters.node_crypto_adapter,
			unique_token_adapter: adapters.unique_token_adapter,
		});
		let recovered_source_text = "";
		try {
			const scenario = new ProjectTextSnapshotScenario({
				project_context_adapters: adapters,
				python_ast_parser: new PythonAstData(bridge.options(new LintStageTimer())),
				source_io,
				file_io,
				reporting_root: PROJECT_ROOT,
			});
			recovered_source_text = scenario
				.lint_context({
					repo_root: root,
					project_files: [selected_file, missing_file],
					source_texts: new Map([[selected_file, "export const selected = 10;\n"]]),
				})
				.source_record(missing_file).text;
		} finally {
			bridge._worker.close();
		}
		expect(recovered_source_text).toBe("export const recovered = 2;\n");
	});
});
