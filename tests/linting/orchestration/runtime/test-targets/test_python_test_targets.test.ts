import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { TestFileOrganization } from "src/linting/orchestration/runtime/test-targets/test_file_organization";
import { TestTargets } from "src/linting/orchestration/runtime/test-targets/test_targets";
import { TestTargetImportExtractor } from "src/linting/test-target-imports/test_target_import_extractor";
import { TestTargetImportUsageIndex } from "src/linting/test-target-imports/test_target_import_usage_index";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { AstPythonImport } from "src/types";
import { MockTestPathChecker } from "tests/linting/orchestration/runtime/test-targets/mock_test_path_checker";

describe("test target resolution", () => {
	test("does not count imports used only under TYPE_CHECKING", () => {
		const imports: AstPythonImport[] = [
			{ line: 1, kind: "from", module: "src.core.token_value", names: [{ name: "TokenValue", alias: "" }] },
			{
				line: 2,
				kind: "from",
				module: "src.python_bridge.python_ast_tree",
				names: [{ name: "PythonAstTree", alias: "" }],
			},
		];
		const source = [
			"from typing import TYPE_CHECKING",
			"if TYPE_CHECKING:",
			"    from src.core.token_value import TokenValue",
			"from src.python_bridge.python_ast_tree import PythonAstTree",
			"def inspect(source: str):",
			"    tree = PythonAstTree(source)",
			"    return tree.ast()",
			"class TestAst:",
			"    def test_ast(self):",
			"        return inspect('class Parcel: pass')",
		].join("\n");
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const import_analyzer = new TestTargetImportExtractor(
			test_target_ast_adapters,
			new TestTargetImportUsageIndex(test_target_ast_adapters),
		);
		const result = import_analyzer.python(imports, source);

		expect(result.map((item) => [item.specifier, item.usage_count])).toEqual([
			["src.core.token_value", 0],
			["src.python_bridge.python_ast_tree", 1],
		]);
	});

	test("counts TypeScript import uses and excludes type-only and test-support imports", () => {
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const import_analyzer = new TestTargetImportExtractor(
			test_target_ast_adapters,
			new TestTargetImportUsageIndex(test_target_ast_adapters),
		);
		const source = ast_adapters.compiler.source_files.source_file(
			"target-imports.ts",
			[
				'import { Widget as ImportedWidget, unused_value } from "src/linting/widget";',
				'import type { WidgetModel } from "src/linting/widget-model";',
				'import { Fixture } from "tests/core/fixture";',
				"const widget = new ImportedWidget();",
				"widget.render();",
				"Fixture.create();",
			].join("\n"),
			true,
			"typescript",
		);

		expect(import_analyzer.production_typescript(source)).toEqual([
			{ specifier: "src/linting/widget", names: ["Widget"], usage_count: 1 },
			{ specifier: "src/linting/widget", names: ["unused_value"], usage_count: 0 },
		]);
	});

	test("resolves application and project-root packages", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization(
			"/project",
			new MockTestPathChecker("/project/src/payments"),
			path_adapter,
		);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const targets = new TestTargets(
			"/project",
			organization,
			new MockTestPathChecker(),
			test_target_ast_adapters,
			path_adapter,
		);
		const application = targets.valid("tests/payments/test_reader.py", "from payments.reader import Reader\n", true, [
			{ line: 1, kind: "from", module: "payments.reader", names: [{ name: "Reader", alias: "" }] },
		]);
		const project_root = targets.valid(
			"tests/performance/test_report.py",
			"from performance.performance_report import PerformanceReport\n",
			true,
			[
				{
					line: 1,
					kind: "from",
					module: "performance.performance_report",
					names: [{ name: "PerformanceReport", alias: "" }],
				},
			],
		);

		expect({ application, project_root }).toEqual({ application: true, project_root: true });
	});

	test("resolves Python bridge imports from the test's source root", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization("/project", new MockTestPathChecker(), path_adapter);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const targets = new TestTargets(
			"/project",
			organization,
			new MockTestPathChecker(),
			test_target_ast_adapters,
			path_adapter,
		);
		const imports: AstPythonImport[] = [
			{
				line: 1,
				kind: "from",
				module: "python_bridge_entrypoint",
				names: [{ name: "PythonBridgeEntrypoint", alias: "" }],
			},
			{
				line: 2,
				kind: "from",
				module: "implementation.ast.python_ast_node_index",
				names: [{ name: "PythonAstNodeIndex", alias: "" }],
			},
		];

		expect({
			python_bridge: targets.valid(
				"tests/python-bridge/test-targets.test.py",
				"from python_bridge_entrypoint import PythonBridgeEntrypoint\nfrom implementation.ast.python_ast_node_index import PythonAstNodeIndex",
				true,
				imports,
			),
		}).toEqual({ python_bridge: true });
	});

	test("does not anchor to imported test-support modules", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization("/project", new MockTestPathChecker(), path_adapter);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const targets = new TestTargets(
			"/project",
			organization,
			new MockTestPathChecker(),
			test_target_ast_adapters,
			path_adapter,
		);
		const imports: AstPythonImport[] = [
			{
				line: 1,
				kind: "from",
				module: "tests.performance.support",
				names: [{ name: "SnapshotFixture", alias: "" }],
			},
			{
				line: 2,
				kind: "from",
				module: "performance.performance_report",
				names: [{ name: "PerformanceReport", alias: "" }],
			},
		];
		const source = [
			"from tests.performance.support import SnapshotFixture",
			"from performance.performance_report import PerformanceReport",
			"SnapshotFixture()",
			"SnapshotFixture()",
			"SnapshotFixture()",
			"PerformanceReport()",
		].join("\n");

		expect(targets.valid("tests/performance/test_report.py", source, true, imports)).toBe(true);
	});

	test("continues to a matching declaration when the most-used import has another test root", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization("/project", new MockTestPathChecker(), path_adapter);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const targets = new TestTargets(
			"/project",
			organization,
			new MockTestPathChecker(),
			test_target_ast_adapters,
			path_adapter,
		);
		const imports: AstPythonImport[] = [
			{
				line: 1,
				kind: "from",
				module: "payments.reader.domain",
				names: [
					{ name: "PaymentReader", alias: "" },
					{ name: "PaymentWriter", alias: "" },
				],
			},
			{ line: 2, kind: "from", module: "payments.service", names: [{ name: "PaymentService", alias: "" }] },
		];
		const source = [
			"from payments.reader.domain import PaymentReader, PaymentWriter",
			"from payments.service import PaymentService",
			"PaymentReader()",
			"PaymentReader()",
			"PaymentReader()",
			"PaymentWriter()",
			"PaymentWriter()",
			"PaymentWriter()",
			"PaymentService()",
			"PaymentService()",
			"PaymentService()",
			"PaymentService()",
			"PaymentService()",
		].join("\n");

		expect({
			less_used: targets.valid("tests/payments/reader/test_reader.py", source, true, imports),
			most_used: targets.valid("tests/payments/test_service.py", source, true, imports),
		}).toEqual({ less_used: true, most_used: true });
	});

	test("uses normalized Python imports instead of matching source strings", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization(
			"/project",
			new MockTestPathChecker("/project/src/payments"),
			path_adapter,
		);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const test_target_ast_adapters = {
			declarations: ast_adapters.declarations,
			expressions: ast_adapters.expressions,
			module_bindings: ast_adapters.module_analysis.module_bindings,
			traversal: ast_adapters.compiler.traversal,
			source_files: ast_adapters.compiler.source_files,
		};
		const targets = new TestTargets(
			"/project",
			organization,
			new MockTestPathChecker(),
			test_target_ast_adapters,
			path_adapter,
		);
		const imports: AstPythonImport[] = [
			{ line: 1, kind: "from", module: "os", names: [{ name: "Path", alias: "" }] },
			{ line: 1, kind: "from", module: "payments.reader", names: [{ name: "Reader", alias: "" }] },
		];

		expect(
			targets.valid(
				"tests/payments/test_reader.py",
				'text = "import payments.not_a_real_module"\nimport os, payments.reader\n',
				true,
				imports,
			),
		).toBe(true);
	});
});
