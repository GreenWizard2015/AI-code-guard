import { expect, test } from "@jest/globals";
import { LintFileName } from "src/core/context/lint_file_name";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { LintStageTimer } from "src/lint_stage_timer";
import { PythonClassDeclarationsIndex } from "src/linting/orchestration/runtime/python/class-ownership/python_class_declarations_index";
import { PythonScanner } from "src/linting/orchestration/runtime/python/python_scanner";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import { TypeScriptAstTypeNodeAdapter } from "src/type_script_ast_type_node_adapter";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TestFixture } from "tests/core/test-fixture";

describe("concrete Python type boundaries", () => {
	test("rejects a concrete parameter type despite a same-named protocol", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const crypto_adapter = new NodeCryptoAdapter();
		const path_adapter = new NodePathAdapter();
		const python_ast_data = new PythonAstData({
			worker: test_fixture.worker(),
			analysis_identity: new ProjectAnalysisIdentity(
				test_fixture.file_io(),
				crypto_adapter,
				path_adapter,
				PROJECT_ROOT,
			),
			default_stage_timer: test_fixture.stage_timer(),
			split_batch_enabled: false,
			file_io: test_fixture.file_io(),
			cache_enabled: false,
			path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const source = ["def consume(value: Item) -> str:", "    return value.value()"].join("\n");
		const ast = python_ast_data.source_ast(source);
		const scanner = new PythonScanner({
			root: "",
			sources: [],
			stage_timer: new LintStageTimer(),
			syntax: new Syntax(new TypeScriptAstTypeNodeAdapter()),
			class_declarations_index: new PythonClassDeclarationsIndex(),
			import_index: new PythonImportFileIndex(path_adapter),
			path_adapter,
		});
		const violations = scanner.lint_python_file(
			{
				file_name: new LintFileName("consumer.py"),
				source_file: "consumer.py",
				text: source,
				project_class_names: new Set(["Item"]),
				python_class_names: new Set(["Item"]),
				project_protocol_names: new Set(["Item"]),
				project_type_names: new Set<string>(),
				project_alias_names: new Set<string>(),
				normalized_ast: ast,
			},
			new LintStageTimer(),
		);

		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }))).toContainEqual({
			file: "consumer.py",
			rule_id: "project-type-boundary",
		});
	});

	test("rejects a concrete return type despite a same-named protocol", () => {
		const test_fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const crypto_adapter = new NodeCryptoAdapter();
		const path_adapter = new NodePathAdapter();
		const python_ast_data = new PythonAstData({
			worker: test_fixture.worker(),
			analysis_identity: new ProjectAnalysisIdentity(
				test_fixture.file_io(),
				crypto_adapter,
				path_adapter,
				PROJECT_ROOT,
			),
			default_stage_timer: test_fixture.stage_timer(),
			split_batch_enabled: false,
			file_io: test_fixture.file_io(),
			cache_enabled: false,
			path_adapter,
			crypto_adapter,
			unique_token_adapter: crypto_adapter,
		});
		const source = ["def build() -> Item:", "    return Item()"].join("\n");
		const ast = python_ast_data.source_ast(source);
		const scanner = new PythonScanner({
			root: "",
			sources: [],
			stage_timer: new LintStageTimer(),
			syntax: new Syntax(new TypeScriptAstTypeNodeAdapter()),
			class_declarations_index: new PythonClassDeclarationsIndex(),
			import_index: new PythonImportFileIndex(path_adapter),
			path_adapter,
		});
		const violations = scanner.lint_python_file(
			{
				file_name: new LintFileName("consumer.py"),
				source_file: "consumer.py",
				text: source,
				project_class_names: new Set(["Item"]),
				python_class_names: new Set(["Item"]),
				project_protocol_names: new Set(["Item"]),
				project_type_names: new Set<string>(),
				project_alias_names: new Set<string>(),
				normalized_ast: ast,
			},
			new LintStageTimer(),
		);
		expect(violations.map((item) => ({ file: item.file(), rule_id: item.rule_id() }))).toContainEqual({
			file: "consumer.py",
			rule_id: "project-type-boundary",
		});
	});
});
