export const TESTING_RULE_DATA = {
	"assertion-list-size": {
		message: "assertions must not use hardcoded lists with more than 2 items",
		hint: "Compare named object fields or use a list of at most 2 items. Do not: use long positional lists whose values have no named meaning inside an assertion.",
		scope_category: "file",
	},
	"test-production-directory-mix": {
		message: "directory mixes test files ({test_count}) with production files ({production_count})",
		hint: "Move tests into a dedicated tests or __tests__ directory and keep production modules outside it. Do not: keep test and production source files side by side.",
		scope_category: "folder",
		task_report_scope: "directory",
	},
	"assertion-outside-test": {
		message: "test assertions must stay inside test cases",
		hint: 'in test files, keep expect inside test("name", () => {}) in TypeScript and assert or unittest self.assert* inside def test_* in Python. Production files are outside this rule.',
		scope_category: "file",
	},
	"test-file-location": {
		message: "test file must be inside a root tests or __tests__ directory",
		hint: "move the test file below the project-root /tests/ or /__tests__/ path. Do not: keep a test-named file in a production directory or nested test directory.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"e2e-scope": {
		message: "test is outside its selected E2E directory",
		hint: "put each test that uses a listed dependency below the selected E2E directory. For linter tests, the root is selected by TestPathLayout(B <= A).resolve(path, category).",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"e2e-without-integration-import": {
		message: "test in an e2e directory uses neither an integration dependency nor an e2e helper",
		hint: "move the test outside e2e directories unless that specific test uses a listed integration import or an imported helper under tests/**/e2e/**. Do not count unused or side-effect-only imports or another test's usage.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"test-file-organization": {
		message: "test file is not organized below its source module",
		hint: "place the file under tests or __tests__, include the matching module path from the project root or src, and optionally use a unit or integration directory before the module or before the test file.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"test-targets": {
		message: "test imports do not identify a source root",
		hint: "Import at least one production module outside tests or __tests__. The common source root of those imports must match the test path. Target existence is not checked.",
		scope_category: "folder",
		task_report_scope: "file-placement",
	},
	"test-production-usage": {
		message: "test does not use an imported production class or function",
		hint: "Exercise at least one imported production class or function in every test body. Do not: count setup outside the test, side-effect imports, or test-support imports as production behavior.",
		scope_category: "file",
	},
	"production-test-import": {
		message: "production file imports test file {target}",
		hint: "Move shared code into a production module or keep the import inside tests. Do not: make production code depend on tests.",
		scope_category: "folder",
	},
	"typescript-type-assertion": {
		message: "do not use TypeScript type assertions",
		hint: "narrow with an AST/type predicate, validate at the boundary, or change the contract so the type is known. Do not: silence the compiler with as Type or <Type>value.",
		scope_category: "file",
	},
	"python-test-shape": {
		message: "python tests must be class methods",
		hint: "move the test into a Test* class and keep it as a method. Do not: define top-level pytest test functions.",
		scope_category: "file",
	},
	"python-test-class-inheritance": {
		message: "Python test class must inherit from unittest.TestCase",
		hint: "make every Python test class inherit from exactly one fully qualified unittest.TestCase. Do not: use pytest, project helpers, multiple bases, or no base class.",
		scope_category: "file",
	},
	"python-test-framework-consistency": {
		message: "use unittest in every Python test file",
		hint: "import unittest and use unittest.TestCase for Python tests. Do not: use pytest as the test framework.",
		scope_category: "file",
	},
	"python-test-assert": {
		message: "Python unittest test must contain a direct self.assert* assertion",
		hint: "Add self.assert* directly to the unittest test method body. Do not: hide it in a helper, condition, or nested function.",
		scope_category: "file",
	},
	"python-test-assert-ending": {
		message: "Python unittest assertions must be the final consecutive statements",
		hint: "Move every self.assert* call to the end of the unittest test method and keep assertions together at test level. Do not: put assertions inside conditions or execute code after the final assertion.",
		scope_category: "file",
	},
	"python-test-assertion-alias": {
		message: "Python tests must not alias unittest assertions",
		hint: "Call self.assert* directly in the test method. Do not: store assertions in variables, tuples, lists, or mappings before calling them.",
		scope_category: "file",
	},
	"python-test-assert-statement": {
		message: "Python tests must not use bare assert statements",
		hint: "Use unittest self.assert* methods so the test has an explicit assertion contract. Do not: use Python assert statements in tests.",
		scope_category: "file",
	},
	"python-test-subtest": {
		message: "Python tests must not use self.subTest",
		hint: "use parameterized.expand(...) for parameterized cases. Do not: group cases with with self.subTest(...).",
		scope_category: "file",
	},
	"test-assertion-grouping": {
		message: "group 3 or more test assertions in one object literal",
		hint: "Combine related actual and expected values into object literals and compare them with one assertion. Do not: repeat separate assertions for one result shape.",
		scope_category: "file",
	},
	"test-too-many-assertions": {
		message: "test has too many assertions and is too complex",
		hint: "Split the test into smaller atomic tests with one focused behavior each. Do not: keep unrelated assertions in one test.",
		scope_category: "file",
	},
	"test-order-dependency": {
		message: "multiple tests mutate shared module state {name}",
		hint: "Create fresh state inside each test or reset it in explicit test setup. Do not: let test cases depend on the order of mutations to one module-level collection.",
		scope_category: "file",
	},
	"test-time-dependency": {
		message: "test depends on uncontrolled time or randomness",
		hint: "Inject a clock or deterministic random source into unit tests. Do not: read real time, sleep, or generate unseeded randomness in a test body.",
		scope_category: "file",
	},
	"fixture-complexity": {
		message: "test fixture setup is too complex",
		hint: "Move cohesive setup into a named fixture object or helper with one responsibility. Do not: keep unrelated environment, data, and transport setup in one lifecycle hook.",
		scope_category: "file",
	},
	"test-duplicate-setup": {
		message: "test contains consecutive duplicate setup statements",
		hint: "remove the duplicate setup statement or extract shared setup into one explicit fixture. Do not: repeat the same top-level setup operation consecutively before assertions.",
		scope_category: "file",
	},
	"test-hidden-operations": {
		message: "test files must not define shared state, helpers, or lifecycle setup",
		hint: "keep only imports, suites, and test cases at module or suite scope; put test-specific values inside each test. Do not: define shared variables, helper functions/classes/methods, pytest fixtures, or before/after/setup/teardown hooks.",
		scope_category: "file",
	},
	"inline-assertion-object-literals": {
		message: "object literal aliases in equality assertions must be inlined",
		hint: "Pass object literals directly to the equality assertion instead of assigning them to temporary names used only by that assertion. Do not: name both actual and expected objects solely to compare them.",
		scope_category: "file",
	},
	"test-type-check": {
		message: "tests must verify behavior instead of runtime types",
		hint: "Assert returned values or observable effects. A type is not behavior. Do not: use isinstance, type comparisons, instanceof, typeof, Array.isArray, or type matchers in a test.",
		scope_category: "file",
	},
	"typescript-console-mock-in-test": {
		message: "do not mock console in tests",
		hint: "assert the returned value or collected diagnostics directly. Do not: mock console methods to verify behavior.",
		scope_category: "file",
	},
	"typescript-console-in-test": {
		message: "do not use console in tests",
		hint: "assert the returned value or collected diagnostics directly. Do not: call console methods from a Jest test.",
		scope_category: "file",
	},
	"runtime-patching": {
		message: "do not patch or replace existing behavior",
		hint: "Define a test double that implements the dependency protocol and inject it into the subject. Do not: patch imported functions, object methods, modules, or globals.",
		scope_category: "project",
	},
	"test-min-count": {
		message: "test suite has too few test cases (found {count})",
		hint: "Add a focused test case or remove an unnecessary suite. Do not: add a placeholder test to satisfy the minimum.",
		scope_category: "file",
	},
	"test-max-count": {
		message: "test suite has too many test cases (found {count})",
		hint: "Split the suite by cohesive behavior. Do not: keep unrelated test cases in one suite.",
		scope_category: "folder",
	},
	"typescript-jest-test-ending": {
		message: "Jest test must end with an expect assertion",
		hint: "Finish every Jest test callback with an expect assertion. Do not: leave cleanup, logging, or other statements after the final assertion.",
		scope_category: "file",
	},
	"typescript-jest-test-in-describe": {
		message: "Jest test case must be declared inside a describe(...) suite",
		hint: "Place every test(...) and it(...) call inside a describe(...) callback. Do not: declare test cases at module scope.",
		scope_category: "file",
	},
	"typescript-jest-test-lambda": {
		message: "Jest test must use an arrow-function callback",
		hint: 'Write each Jest test as test("...", () => {}). Do not: pass a function declaration or function expression as the test callback.',
		scope_category: "file",
	},
	"typescript-jest-test-expect": {
		message: "Jest test must contain a direct expect assertion",
		hint: "Add an expect assertion directly to the Jest test callback. Do not: hide it in a helper callback, condition, or nested function.",
		scope_category: "file",
	},
	"typescript-jest-type-only-test": {
		message: "Jest test checks only type or object shape",
		hint: "Assert the actual returned value or observable behavior. Do not: check only types, fields, methods, or object shape.",
		scope_category: "file",
	},
	"test-exception-only": {
		message: "test checks only that an exception is raised",
		hint: "Assert the returned value or observable behavior. If there is no direct result, test the next public boundary, such as the server response instead of the request handler. Do not: test only that an internal call throws.",
		scope_category: "file",
	},
	"test-only-usage": {
		message: '{kind} "{label}" is referenced only from tests',
		hint: "Add a real production use or remove/refactor the declaration; test references alone do not establish production usage.",
		scope_category: "file",
	},
	"unasserted-async-completion": {
		message: "test starts a local async operation without observing its completion",
		hint: "Await or return the local async operation in the test. Do not: leave a direct local async call as a standalone test statement.",
		scope_category: "file",
	},
	"test-max-size": {
		message: "test is too long",
		hint: "split the test into smaller tests that each verify one behavior. Do not: bypass the limit with nested callbacks, compressed expressions, or arbitrary wrappers.",
		scope_category: "file",
	},
	"test-min-size": {
		message: "test is too short",
		hint: "add the missing behavior assertion or combine the test with a meaningful scenario. Do not: add padding only to satisfy the size limit.",
		scope_category: "file",
	},
} as const;
