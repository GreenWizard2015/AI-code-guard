import { describe, expect, test } from "@jest/globals";
import { EMPTY_REQUIRE_ALIAS_NAMES, TEST_PATH_SUFFIXES } from "src/constants";
import { TYPESCRIPT_INTEGRATION_IMPORT_ROOTS } from "src/linting/constants";
import { TypeScriptImportSpecifierCollector } from "src/parser/analysis/module-resolution/type_script_import_specifier_collector";
import { TestPathSyntax } from "src/test_path_syntax";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TestPathKind } from "src/types";
import ts from "typescript";

describe("coding-lint test file location rule", () => {
	test("requires test-suffixed files to be below tests", () => {
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		const paths = ["feature.test.ts", "feature.spec.ts", "feature_test.py", "test_feature.py", "testRegion.py"];
		const location_violations = paths.filter(
			(path) =>
				syntax.classify(path).has(TestPathKind.TestFile) && !syntax.classify(path).has(TestPathKind.RootTestsFile),
		);
		const violating_files = location_violations.map((path) => path.split("/").pop() ?? "");

		expect({
			count: violating_files.length,
			files: Object.fromEntries(violating_files.map((file) => [file, true])),
		}).toEqual({
			count: 5,
			files: {
				"feature.spec.ts": true,
				"feature.test.ts": true,
				"feature_test.py": true,
				"testRegion.py": true,
				"test_feature.py": true,
			},
		});
	});

	test("accepts only root tests and __tests__ directories", () => {
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		expect({
			tests: syntax.classify("tests/feature.test.ts").has(TestPathKind.RootTestsFile),
			jest: syntax.classify("__tests__/feature.spec.ts").has(TestPathKind.RootTestsFile),
			nested_tests: syntax.classify("src/tests/feature.test.ts").has(TestPathKind.RootTestsFile),
			nested_jest: syntax.classify("src/__tests__/feature.spec.ts").has(TestPathKind.RootTestsFile),
		}).toEqual({ tests: true, jest: true, nested_tests: false, nested_jest: false });
	});

	test("rejects nested test directories", () => {
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		const paths = ["src/tests/feature.test.ts", "src/__tests__/feature.spec.ts"];
		const nested_tests = paths.filter(
			(path) =>
				syntax.classify(path).has(TestPathKind.TestFile) && !syntax.classify(path).has(TestPathKind.RootTestsFile),
		);

		expect(nested_tests).toEqual(paths);
	});

	test("classifies end-to-end paths separately from integration imports", () => {
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES, TYPESCRIPT_INTEGRATION_IMPORT_ROOTS);
		expect({
			e2e_path: syntax.inside_integration_tree("tests/domain/e2e/service.test.ts"),
			ordinary_path: syntax.inside_integration_tree("tests/domain/service.test.ts"),
			node_child_process: syntax.integration_import_present(["node:child_process"]),
			node_subpath: syntax.integration_import_present(["node:fs/promises"]),
			unlisted_node_import: syntax.integration_import_present(["node:assert"]),
		}).toEqual({
			e2e_path: true,
			ordinary_path: false,
			node_child_process: true,
			node_subpath: true,
			unlisted_node_import: false,
		});
	});

	test("selects the central E2E root exactly when its file count reaches the nested count", () => {
		const central_when_tied = new TestPathSyntax(
			TEST_PATH_SUFFIXES,
			[],
			["tests/e2e/core/central.test.ts", "tests/core/e2e/nested.test.ts"],
		);
		const nested_when_larger = new TestPathSyntax(
			TEST_PATH_SUFFIXES,
			[],
			["tests/core/e2e/first.test.ts", "tests/core/e2e/second.test.ts", "tests/e2e/core/central.test.ts"],
		);
		expect({
			central_e2e: central_when_tied.inside_integration_tree("tests/e2e/core/central.test.ts"),
			nested_e2e: central_when_tied.inside_integration_tree("tests/core/e2e/nested.test.ts"),
			preserves_module_e2e_directory: central_when_tied.inside_integration_tree("tests/e2e/core/e2e/service.test.ts"),
			nested_selected: nested_when_larger.inside_integration_tree("tests/core/e2e/first.test.ts"),
			central_rejected: nested_when_larger.inside_integration_tree("tests/e2e/core/central.test.ts"),
		}).toEqual({
			central_e2e: true,
			nested_e2e: false,
			preserves_module_e2e_directory: true,
			nested_selected: true,
			central_rejected: false,
		});
	});

	test("finds configured test category labels in any path segment", () => {
		const syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		expect({
			found: syntax.category_for_path("tests/e2e/core/cache.test.ts", ["core", "performance"]),
			missing: syntax.category_for_path("tests/domain/e2e/service.test.ts", ["core", "performance"]),
		}).toEqual({ found: "core", missing: "" });
	});

	test("collects marked dynamic and CommonJS imports inside test hooks", () => {
		const source_file = ts.createSourceFile(
			"service.test.ts",
			[
				"beforeAll(async () => { await import('node:http'); });",
				"beforeEach(() => { require('socket.io-client'); });",
			].join("\n"),
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapters = new TypeScriptAstAdapters();
		const adapter_dependencies = ast_adapters.dependencies();
		const collector = new TypeScriptImportSpecifierCollector(
			source_file,
			EMPTY_REQUIRE_ALIAS_NAMES,
			adapter_dependencies,
			false,
		);
		const imports = collector.collect();
		const integration_collector = new TypeScriptImportSpecifierCollector(
			source_file,
			EMPTY_REQUIRE_ALIAS_NAMES,
			adapter_dependencies,
			true,
		);
		const integration_imports = integration_collector.collect();
		expect({
			dynamic_import_collected: imports.includes("node:http"),
			commonjs_default_ignored: !imports.includes("socket.io-client"),
			commonjs_integration_collected: integration_imports.includes("socket.io-client"),
		}).toEqual({
			dynamic_import_collected: true,
			commonjs_default_ignored: true,
			commonjs_integration_collected: true,
		});
	});
});
