import { LintFileName } from "src/core/context/lint_file_name";
import { LintProjectContextStore } from "src/core/project-context/lint_project_context_store";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { ProjectNameRegistry } from "src/core/support/project_name_registry";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectNameRegistryPythonSource } from "tests/core/support/project_name_registry_python_source";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("ProjectNameRegistry", () => {
	test("collects interface names without rescanning classes for every declaration", () => {
		const file = "/tmp/project-name-registry/module.ts";
		const text = [
			"class Service {}",
			"interface ServiceContract {}",
			"type ServiceOptions = { enabled: boolean };",
		].join("\n");
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(file, text);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const source_file_map_cache = new SourceFileMapCache();
		const record: LintSourceRecordData = {
			absolute_path: file,
			relative_path: "module.ts",
			file_name: new LintFileName("module.ts"),
			text,
			normalized_ast: ast_file.normalized(),
			language: "typescript",
			typescript_ast: ast_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const context: LintProjectContextContract = new LintProjectContextStore(
			[record],
			{
				source_reads: 1,
				typescript_parses: 1,
				python_parses: 0,
				source_records: 1,
			},
			new SourceText(),
		);

		const registry = new ProjectNameRegistry(
			{
				repo_root: "/tmp/project-name-registry",
				project_files: [file],
				context,
			},
			new NodePathAdapter(),
		);
		const names = registry.names();

		const interface_names = [...names.project_interface_names];
		interface_names.sort();
		const source_records = context.files();
		expect({
			interface_names,
			stable_source_records: context.files() === source_records,
		}).toEqual({ interface_names: ["ServiceContract", "ServiceOptions"], stable_source_records: true });
	});

	test("keeps the implementation class out of project interface names", () => {
		const file = "/tmp/project-name-registry/class.ts";
		const text = "class Service {}\ninterface ServiceContract {}\n";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(file, text);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const source_file_map_cache = new SourceFileMapCache();
		const record: LintSourceRecordData = {
			absolute_path: file,
			relative_path: "class.ts",
			file_name: new LintFileName("class.ts"),
			text,
			normalized_ast: ast_file.normalized(),
			language: "typescript",
			typescript_ast: ast_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const context: LintProjectContextContract = new LintProjectContextStore(
			[record],
			{
				source_reads: 1,
				typescript_parses: 1,
				python_parses: 0,
				source_records: 1,
			},
			new SourceText(),
		);
		const registry = new ProjectNameRegistry(
			{
				repo_root: "/tmp/project-name-registry",
				project_files: [file],
				context,
			},
			new NodePathAdapter(),
		);
		const names = registry.names();

		expect([...names.project_interface_names]).toEqual(["ServiceContract"]);
	});

	test("keeps Python enums in project types but not implementation class names", () => {
		const python_source = new ProjectNameRegistryPythonSource(new SourceFileMapCache());
		const source = python_source.source();
		const context = new LintProjectContextStore(
			[source],
			{ source_reads: 1, typescript_parses: 0, python_parses: 1, source_records: 1 },
			new SourceText(),
		);
		const source_names = new ProjectNameRegistry(
			{
				repo_root: "/tmp/project-name-registry",
				project_files: [source.absolute_path],
				context,
			},
			new NodePathAdapter(),
		);

		const class_name_list = source_names.names_for_source(source, false);
		const type_name_list = source_names.names_for_source(source, true);
		const class_names = new Set(class_name_list);
		const type_names = new Set(type_name_list);
		expect({
			class_names: { service: class_names.has("Service"), count: class_name_list.length },
			type_names: {
				status: type_names.has("Status"),
				mode: type_names.has("Mode"),
				retry_count: type_names.has("RetryCount"),
				service: type_names.has("Service"),
				reader_contract: type_names.has("ReaderContract"),
				count: type_name_list.length,
			},
			class_names_include_contract: class_names.has("ReaderContract"),
		}).toEqual({
			class_names: { service: true, count: 1 },
			type_names: {
				status: true,
				mode: true,
				retry_count: true,
				service: true,
				reader_contract: true,
				count: 5,
			},
			class_names_include_contract: false,
		});
		expect(source_names.names_for_source(source, true)).toContain("ReaderContract");
	});

	test("does not treat a sibling root with a shared path prefix as project source", () => {
		const file = "/tmp/project-name-registry-external/module.ts";
		const text = "export class ExternalType {}";
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create(file, text);
		const traversal = new TypeScriptAstTraversal(ast_file.source_file_node(), ast_file_fixture.module_dependencies());
		const source_file_map_cache = new SourceFileMapCache();
		const record: LintSourceRecordData = {
			absolute_path: file,
			relative_path: "module.ts",
			file_name: new LintFileName("module.ts"),
			text,
			normalized_ast: ast_file.normalized(),
			language: "typescript",
			typescript_ast: ast_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const context = new LintProjectContextStore(
			[record],
			{ source_reads: 1, typescript_parses: 1, python_parses: 0, source_records: 1 },
			new SourceText(),
		);
		const registry = new ProjectNameRegistry(
			{
				repo_root: "/tmp/project-name-registry",
				project_files: [file],
				context,
			},
			new NodePathAdapter(),
		);

		expect([...registry.names().project_type_names]).toEqual([]);
	});
});
