import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { TestFileOrganization } from "src/linting/orchestration/runtime/test-targets/test_file_organization";
import { TestTargets } from "src/linting/orchestration/runtime/test-targets/test_targets";
import { TestTargetImports } from "src/linting/test_target_imports";
import type { AstPythonImport } from "src/model/ast/normalized_ast_types";
import { MockTestPathChecker } from "tests/linting/orchestration/runtime/test-targets/mock_test_path_checker";

describe("Python test target resolution", () => {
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
		const import_analyzer = new TestTargetImports();
		const result = import_analyzer.python(imports, source);

		expect(result.map((item) => [item.specifier, item.usage_count])).toEqual([
			["src.core.token_value", 0],
			["src.python_bridge.python_ast_tree", 1],
		]);
	});

	test("resolves application and project-root packages", () => {
		const organization = new TestFileOrganization("/project", new MockTestPathChecker("/project/src/payments"));
		const targets = new TestTargets("/project", organization, new MockTestPathChecker());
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
		const organization = new TestFileOrganization("/project", new MockTestPathChecker());
		const targets = new TestTargets("/project", organization, new MockTestPathChecker());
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
		const organization = new TestFileOrganization("/project", new MockTestPathChecker());
		const targets = new TestTargets("/project", organization, new MockTestPathChecker());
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
		const organization = new TestFileOrganization("/project", new MockTestPathChecker());
		const targets = new TestTargets("/project", organization, new MockTestPathChecker());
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
		const organization = new TestFileOrganization("/project", new MockTestPathChecker("/project/src/payments"));
		const targets = new TestTargets("/project", organization, new MockTestPathChecker());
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
