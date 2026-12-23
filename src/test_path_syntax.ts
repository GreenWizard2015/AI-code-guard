import {
	DUNDER_TESTS_DIRECTORY_FRAGMENT,
	DUNDER_TESTS_DIRECTORY_PREFIX,
	LINTER_TEST_PATH_CATEGORY_LABELS,
	TESTS_DIRECTORY_FRAGMENT,
	TESTS_DIRECTORY_PREFIX,
} from "src/constants";
import { TestPathLayout } from "src/linting/orchestration/runtime/test-targets/paths/test_path_layout";
import type { TestIntegrationPathSyntaxContract } from "src/shared_services_protocols";
import type { TestPathLayoutContract, TestPathSuffixes } from "src/testing_protocols";
import { TestPathKind } from "src/types";

/** Responsibilities: _test path classification_, _language-specific test file detection_. **/
export class TestPathSyntax implements TestIntegrationPathSyntaxContract {
	private readonly _suffixes: TestPathSuffixes;
	private readonly _integration_import_roots: readonly string[];
	private readonly _path_layout: TestPathLayoutContract;

	/** Responsibilities: _test path count comparison_. **/
	private central_root_selected(paths: readonly string[]): boolean {
		const counts = paths.reduce(
			(layout_counts, path) => {
				const segments = path.split("\\").join("/").split("/");
				const tests_index = segments.indexOf("tests");
				const integration_index = segments.indexOf("e2e", tests_index + 1);
				const central = Number(tests_index >= 0 && integration_index === tests_index + 1);
				const nested = Number(
					tests_index >= 0 && integration_index === segments.length - 2 && integration_index !== tests_index + 1,
				);
				return {
					central: layout_counts.central + central,
					nested: layout_counts.nested + nested,
				};
			},
			{ central: 0, nested: 0 },
		);
		return counts.nested <= counts.central;
	}

	/** Responsibilities: _Python test filename_. **/
	private standard_python_test(file_name: string): boolean {
		if (file_name.startsWith("test") && file_name.endsWith(".py")) {
			return true;
		}
		return this._suffixes.python.some((suffix) => file_name.endsWith(suffix));
	}

	/** Responsibilities: _test filename classification_. **/
	private classify_test_filename(file_name: string, kinds: Set<TestPathKind>): void {
		const configured_test_file = this._suffixes.test_file.some((suffix) => file_name.endsWith(suffix));
		if (configured_test_file || this.standard_python_test(file_name)) {
			kinds.add(TestPathKind.TestFileName);
			kinds.add(TestPathKind.TestFile);
		}
		if (this._suffixes.typescript.some((suffix) => file_name.endsWith(suffix))) {
			kinds.add(TestPathKind.TypeScriptTestFile);
		}
	}

	/** Responsibilities: _test directory classification_. **/
	private classify_test_directory(normalized_path: string, kinds: Set<TestPathKind>): void {
		const root_test_directory =
			normalized_path.startsWith(TESTS_DIRECTORY_PREFIX) || normalized_path.startsWith(DUNDER_TESTS_DIRECTORY_PREFIX);
		const nested_test_directory =
			normalized_path.includes(TESTS_DIRECTORY_FRAGMENT) || normalized_path.includes(DUNDER_TESTS_DIRECTORY_FRAGMENT);
		const in_test_directory = root_test_directory || nested_test_directory;
		if (in_test_directory) {
			kinds.add(TestPathKind.TestFile);
			kinds.add(TestPathKind.TypeScriptTestFile);
		}
		if (root_test_directory) {
			kinds.add(TestPathKind.RootTestsFile);
		}
	}

	/** Responsibilities: _test path categories_. **/
	private classify_normalized_path(normalized: string): ReadonlySet<TestPathKind> {
		const file_name = normalized.slice(normalized.lastIndexOf("/") + 1);
		const kinds = new Set<TestPathKind>();
		this.classify_test_filename(file_name, kinds);
		this.classify_test_directory(normalized, kinds);
		return kinds;
	}

	/** Responsibilities: _test path policy ownership_. **/
	public constructor(
		suffixes: TestPathSuffixes,
		integration_import_roots: readonly string[] = [],
		project_paths: readonly string[] = [],
	) {
		this._suffixes = suffixes;
		this._integration_import_roots = [...integration_import_roots];
		this._path_layout = new TestPathLayout(this.central_root_selected(project_paths));
	}

	/** Responsibilities: _test path classification_. **/
	public classify(file: string): ReadonlySet<TestPathKind> {
		const normalized = file.split("\\").join("/");
		return this.classify_normalized_path(normalized);
	}

	/** Responsibilities: _end-to-end directory lookup_. **/
	public inside_integration_tree(test_path: string): boolean {
		const segments = test_path.split("\\").join("/").split("/");
		const tests_index = segments.indexOf("tests");
		const in_integration_tree = tests_index >= 0 && segments.slice(tests_index + 1, -1).includes("e2e");
		const category = this.category_for_path(test_path, LINTER_TEST_PATH_CATEGORY_LABELS);
		if (category.length === 0) {
			return in_integration_tree;
		}
		return in_integration_tree && this._path_layout.resolve(test_path, category) === segments.join("/");
	}

	/** Responsibilities: _noncanonical E2E path detection_. **/
	public integration_path_misplaced(test_path: string): boolean {
		const category = this.category_for_path(test_path, LINTER_TEST_PATH_CATEGORY_LABELS);
		if (category.length === 0) {
			return false;
		}
		const segments = test_path.split("\\").join("/").split("/");
		const tests_index = segments.indexOf("tests");
		const in_integration_tree = tests_index >= 0 && segments.slice(tests_index + 1, -1).includes("e2e");
		return in_integration_tree && this._path_layout.resolve(test_path, category) !== segments.join("/");
	}

	/** Responsibilities: _integration import classification_. **/
	public integration_import_present(import_specifiers: readonly string[]): boolean {
		return import_specifiers.some((specifier) =>
			this._integration_import_roots.some((root) => {
				return specifier === root || specifier.startsWith(`${root}/`) || specifier.startsWith(`${root}.`);
			}),
		);
	}

	/** Responsibilities: _path category lookup_. **/
	public category_for_path(path: string, labels: readonly string[]): string {
		const label_set = new Set(labels);
		const normalized_segments = path.split("\\").join("/").split("/");
		for (const segment of normalized_segments) {
			if (label_set.has(segment)) {
				return segment;
			}
		}
		return "";
	}
}
