import "src/core/project-context/lint_project_context_creator";
import "src/lint_stage_timer";
import { describe, expect, test } from "@jest/globals";
import { NodePathAdapter } from "src/node_path_adapter";
import { TestTargetFileMatch } from "src/linting/orchestration/runtime/test-targets/paths/test_target_file_match";
import { TestFileOrganization } from "src/linting/orchestration/runtime/test-targets/test_file_organization";
import { MockTestPathChecker } from "tests/linting/orchestration/runtime/test-targets/mock_test_path_checker";

describe("test file path classification", () => {
	test("accepts module and scope layouts", () => {
		const root = "/project";
		const path_checker = new MockTestPathChecker("/project/src/payments", "/project/tools");
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization(root, path_checker, path_adapter);
		const result = {
			module: organization.for_file("tests/payments/api/payment.test.ts").valid(),
			leading_scope: organization.for_file("tests/unit/payments/api/payment.test.ts").valid(),
			leading_subscope: organization.for_file("tests/performance/load/payments/api/payment.test.ts").valid(),
			trailing_scope: organization.for_file("tests/payments/api/integration/payment.test.ts").valid(),
			trailing_subscope: organization.for_file("tests/payments/api/acceptance/uat/payment.test.ts").valid(),
			jest_directory: organization.for_file("__tests__/payments/api/payment.spec.ts").valid(),
			jest_plain_name: organization.for_file("__tests__/payments/api/payment.ts").valid(),
			root_module: organization.for_file("tests/tools/cli.test.ts").valid(),
		};

		expect(result).toEqual({
			module: true,
			leading_scope: true,
			leading_subscope: true,
			trailing_scope: true,
			trailing_subscope: true,
			jest_directory: true,
			jest_plain_name: true,
			root_module: true,
		});
	});

	test("treats architecture as a test grouping rather than a source module", () => {
		const organization = new TestFileOrganization("/project", new MockTestPathChecker(), new NodePathAdapter());

		const module_paths = organization.for_file("tests/bridge/ts/core/architecture/metrics.test.ts").module_paths();
		expect(module_paths.map((path) => path.join("/"))).toEqual([
			"core",
			"bridge/ts/core/architecture",
		]);
	});

	test("matches a source module before an end-to-end scope directory", () => {
		const path_checker = new MockTestPathChecker("/project/performance");
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization("/project", path_checker, path_adapter);
		const test_file = organization.for_file("tests/performance/e2e/test_report.py");

		const target_match = new TestTargetFileMatch(
			"/project",
			"performance/performance_report.py",
			test_file,
			path_adapter,
		);
		const matches_target = target_match.matches();

		expect(test_file.valid()).toBe(true);
		expect(matches_target).toBe(true);
	});

	test("keeps absolute declaration targets inside the project boundary", () => {
		const path_adapter = new NodePathAdapter();
		const organization = new TestFileOrganization("/project", new MockTestPathChecker(), path_adapter);
		const test_file = organization.for_file("tests/performance/e2e/test_report.py");
		const project_target = new TestTargetFileMatch(
			"/project",
			"/project/src/performance/performance_report.py",
			test_file,
			path_adapter,
		);
		const outside_target = new TestTargetFileMatch(
			"/project",
			"/other/src/performance/performance_report.py",
			test_file,
			path_adapter,
		);

		expect({ project_target: project_target.matches(), outside_target: outside_target.matches() }).toEqual({
			project_target: true,
			outside_target: false,
		});
	});

	test("rejects missing modules, wrong roots, and unsupported names", () => {
		const root = "/project";
		const path_checker = new MockTestPathChecker("/project/src/payments");
		const organization = new TestFileOrganization(root, path_checker, new NodePathAdapter());
		const result = {
			missing_module: organization.for_file("tests/orders/order.test.ts").valid(),
			missing_path: organization.for_file("tests/order.test.ts").valid(),
			wrong_root: organization.for_file("src/tests/payments/payment.test.ts").valid(),
			unsupported_name: organization.for_file("tests/payments/payment.ts").valid(),
		};

		expect(result).toEqual({
			missing_module: false,
			missing_path: false,
			wrong_root: false,
			unsupported_name: false,
		});
	});

	test("does not treat the source root as a test module prefix", () => {
		const organization = new TestFileOrganization(
			"/project",
			new MockTestPathChecker("/project/src"),
			new NodePathAdapter(),
		);

		expect(organization.for_file("tests/src/unrelated/test_path_syntax/probe.test.ts").valid()).toBe(false);
	});
});
