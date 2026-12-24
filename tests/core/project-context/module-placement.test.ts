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
import { ModulePlacementAnalyzer } from "src/rules/architecture/module_placement_analyzer";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("module placement boundary and destination diagnostics", () => {
	test("reports a deep dependency nested under a caller directory", () => {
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
			"a/c/b/parser.ts": "export class Parser {}\n",
			"a/c/b/decoder.ts": "export class Decoder {}\n",
			"a/c/service.ts":
				"import { Parser } from './b/parser';\nimport { Decoder } from './b/decoder';\nnew Parser();\nnew Decoder();\n",
			"a/view.ts":
				"import { Parser } from './c/b/parser';\nimport { Decoder } from './c/b/decoder';\nnew Parser();\nnew Decoder();\n",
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
		const options = test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>());
		const analyzer = new ModulePlacementAnalyzer(options);
		const violations = analyzer.collect_language_violations(analyzer.collect_importers(), "typescript");
		const messages = violations.map((item) => item.message());
		const hints = violations.map((item) => item.hint());
		expect({
			files: violations.map((item) => item.file()),
			message: messages.some((message) => message.includes("class Parser")),
			hint: hints.some((hint) => hint.includes("class Parser")),
		}).toEqual({
			files: ["a/c/b/parser.ts", "a/c/b/decoder.ts"],
			message: true,
			hint: true,
		});
	});

	test.each([
		{ member: "class", expected: "class Parser -> a/parser.ts or a/parser/parser.ts" },
		{ member: "constant", expected: "constant CACHE_VALUE -> a/constants.ts" },
		{ member: "type", expected: "type ParserOptions -> a/types.ts" },
		{ member: "interface", expected: "interface ParserContract -> a/types.ts" },
		{ member: "function", expected: "function parse_parser -> functions.ts" },
	])("reports the focused $member destination", ({ expected }) => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const value_context = test_fixture._project_source.with_in_memory_project(
			{
				"a/c/b/parser.ts": [
					"export class Parser {}",
					"export const CACHE_VALUE = 1;",
					"export type ParserOptions = { value: string };",
					"export interface ParserContract { parse(): string; }",
					"export function parse_parser(): Parser { return new Parser(); }",
				].join("\n"),
				"a/c/service.ts":
					"import { Parser, CACHE_VALUE, ParserOptions, ParserContract, parse_parser } from './b/parser';\nvoid Parser; void CACHE_VALUE; void ParserOptions; void ParserContract; void parse_parser;\n",
				"a/view.ts": "import { Parser } from './c/b/parser';\nnew Parser();\n",
			},
			(project) => ({
				value: { root: project.root, paths: [...project.files], source_texts: project.source_texts },
				context: project.context,
			}),
			new Map(),
		);
		const options = test_fixture._project_source.project_source_analysis_options(
			value_context.value,
			value_context.context,
			new Set<string>(),
		);
		const analyzer = new ModulePlacementAnalyzer(options);
		const violations = analyzer.collect_language_violations(analyzer.collect_importers(), "typescript");
		const first_violation = violations[0];
		let message = "";
		if (first_violation !== undefined) {
			message = first_violation.message();
		}
		expect(message.includes(expected)).toBe(true);
	});

	test("allows a focused folder distinct from caller folders", () => {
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
			"a/feature/parser/parser.ts": "export class Parser {}\n",
			"a/feature/service.ts": "import { Parser } from './parser/parser';\nnew Parser();\n",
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
		const analyzer = new ModulePlacementAnalyzer(
			test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>()),
		);
		expect(analyzer.collect_language_violations(analyzer.collect_importers(), "typescript")).toEqual([]);
	});

	test("ignores imported runtime modules outside the linted source inventory", () => {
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
			"a/service.ts": 'import { PythonAstWorker } from "../core/python-ast-worker.mjs";\nvoid PythonAstWorker;\n',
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
		const analyzer = new ModulePlacementAnalyzer(
			test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>()),
		);

		expect(analyzer.collect_language_violations(analyzer.collect_importers(), "typescript")).toEqual([]);
	});

	test("allows a populated domain directory below a shared importer boundary", () => {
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
			"a/core/parsers/parser.ts": "export class Parser {}\n",
			"a/core/parsers/parser_state.ts": "export class ParserState {}\n",
			"a/core/parsers/parser_nodes.ts": "export class ParserNodes {}\n",
			"a/service/service.ts": "import { Parser } from '../../core/parsers/parser';\nnew Parser();\n",
			"a/view/view.ts": "import { Parser } from '../../core/parsers/parser';\nnew Parser();\n",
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
		const analyzer = new ModulePlacementAnalyzer(
			test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>()),
		);

		expect(
			analyzer.collect_language_violations(analyzer.collect_importers(), "typescript").map((item) => item.file()),
		).toEqual([]);
	});

	test("allows a populated domain directory directly below its importer boundary", () => {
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
			"a/core/service.ts": "import { Parser } from './parsers/parser';\nnew Parser();\n",
			"a/core/parsers/parser.ts": "export class Parser {}\n",
			"a/core/parsers/parser_state.ts": "export class ParserState {}\n",
			"a/core/parsers/parser_nodes.ts": "export class ParserNodes {}\n",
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
		const analyzer = new ModulePlacementAnalyzer(
			test_fixture._project_source.project_source_analysis_options(value, context, new Set<string>()),
		);

		expect(
			analyzer.collect_language_violations(analyzer.collect_importers(), "typescript").map((item) => item.file()),
		).toEqual([]);
	});
});
