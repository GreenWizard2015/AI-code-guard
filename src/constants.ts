import type { SourceFileResolverContract } from "src/core/project-source/types";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { SourceReferenceRelation } from "src/source_types";
import type { ReviewStageDefinition } from "src/task_review_types";
import type { TestPathSuffixes } from "src/testing_protocols";
import type { TypeScriptModuleSymbolReference } from "src/type_script_module_protocols";
import type { TypeScriptModuleCache } from "src/type_script_module_protocols";
import type { AstLanguage, TypeScriptPropertySide } from "src/types";
import ts from "typescript";
export const NODE_MODULE_CONTRACT = { specifier: "node:module", create_require: "createRequire" } as const;
export const PYTHON_AST_STAGE_PREFIX = "python-bridge";
export const LINTER_TEST_PATH_CATEGORY_LABELS = [
	"core",
	"documentation_validation",
	"git_ignored_paths",
	"performance",
	"python-bridge",
] as const;
export const EMPTY_REQUIRE_ALIAS_NAMES: ReadonlySet<string> = new Set<string>();
export const EMPTY_MODULE_EXPORT_REFERENCE: TypeScriptModuleSymbolReference = { file: "", name: "" };
export const GLOBAL_THIS_NAME = "globalThis";
export const GET_BUILTIN_MODULE_NAME = "getBuiltinModule";
export const OBJECT_LOOKUP_UNINITIALIZED = "uninitialized";
export const TEST_FILE_SUFFIXES = [
	".test.ts",
	".test.tsx",
	".spec.ts",
	".spec.tsx",
	".test.py",
	".spec.py",
	"_test.py",
] as const;
export const TYPESCRIPT_TEST_SUFFIXES = [".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx"] as const;
export const PYTHON_TEST_SUFFIXES = [".test.py", ".spec.py", "_test.py"] as const;
export const TEST_PATH_SUFFIXES: TestPathSuffixes = {
	test_file: TEST_FILE_SUFFIXES,
	typescript: TYPESCRIPT_TEST_SUFFIXES,
	python: PYTHON_TEST_SUFFIXES,
};
export const MIN_TESTS_PER_SUITE = 2;
export const MAX_TESTS_PER_SUITE = 15;
export const MAX_TEST_ASSERTIONS = 5;
export const MIN_JEST_ASSERTIONS = 3;
export const MIN_TEST_LINES = 3;
export const MAX_TEST_LINES = 15;
export const PYTHON_TESTCASE_BASE = "unittest.TestCase";
export const PYTHON_UNITTEST_FRAMEWORK = "unittest";
export const PYTHON_CONFTEST_FILE_NAME = "conftest.py";

export const MISSING_CACHE_VALUE = "<missing>";
export const IGNORE_DIRECTORY_OPTION = "--ignore-dir";
export const REVIEW_AGENT_OPTION = "--review-agent";
export const SKIP_REVIEW_OPTION = "--skip-review";
export const REMOVED_SKIP_REVIEW_MESSAGE = `${SKIP_REVIEW_OPTION} was removed; omit --review-agent to skip review.`;
export const MARKDOWN_TEXT_SUFFIXES: ReadonlySet<string> = new Set([".md", ".markdown", ".mdown", ".mkdn"]);
export const RULE_DOCUMENT_DIRECTORY = "docs/rules";
export const TEST_RUNNER_DIRECTORY = "test-runner";
export const DOCUMENTATION_VALIDATION_DIRECTORY = "documentation_validation";
export const TYPESCRIPT_TREE_METADATA_FLAGS = {
	import_symbol: 1,
	named_symbol: 2,
	import_issue: 4,
	type_declaration: 8,
	property_access: 16,
	identifier: 32,
	literal: 64,
	source_line: 128,
	call_reference: 256,
} as const;
export const REVIEW_BOUNDARIES_DOCUMENT = "architecture-review-boundaries.md";
export const REVIEW_DATA_LIFECYCLE_DOCUMENT = "architecture-review-data-lifecycle.md";
export const REVIEW_ALGORITHMS_DOCUMENT = "architecture-review-algorithms.md";
export const REVIEW_TESTS_DOCUMENT = "architecture-review-tests.md";
export const REVIEW_ABSTRACTIONS_DOCUMENT = "architecture-review-abstractions.md";

export const MAX_CLASS_LINES = 150;
export const MIN_CLASS_LINES = 15;
export const MAX_CLASS_METHODS = 20;
export const MAX_CLASS_INTERFACES = 3;
export const MIN_FUNCTION_LINES = 3;

export const TYPE_SEPARATORS = "<>[](), |&?.:";
export const MAX_CAMEL_WORDS = 6;
export const METRIC_RULE_IDS = {
	attribute_depth: "attribute-depth",
	class_max_size: "class-max-size",
	class_min_size: "class-min-size",
	class_size: "class-size",
	callable_min_size: "callable-min-size",
	callable_max_size: "callable-max-size",
	argument_count: "argument-count",
} as const;
export const METRIC_KIND_CLASS_SIZE = "class_size";
export const METRIC_KIND_SHORT_CLASS = "short_class";
export const METRIC_KIND_CLASS_METHODS = "class_methods";
export const METRIC_KIND_SHORT_FUNCTION = "short_function";
export const METRIC_KIND_SHORT_METHOD = "short_method";
export const METRIC_KIND_LONG_FUNCTION = "long_function";
export const METRIC_KIND_LONG_METHOD = "long_method";
export const METRIC_KIND_METHOD = "method";
export const METRIC_KIND_FUNCTION = "function";
export const EMPTY_MUTATED_FIELDS: ReadonlySet<string> = new Set<string>();
export const CONSTRUCTOR_NAME = "constructor";
export const PYTHON_CONSTRUCTOR_NAME = "__init__";
export const PYTHON_POST_INIT_METHOD = "__post_init__";
export const CONTRACT_SUFFIX = "Contract";
export const RESOLVER_SUFFIX = "Resolver";
export const PROCEDURAL_CLASS_JOB_TITLE_SUFFIXES = [
	"Manager",
	"Controller",
	"Handler",
	"Processor",
	"Helper",
	"Utils",
	"Utility",
	"Reader",
	"Writer",
	"Parser",
	"Validator",
	"Converter",
	"Sorter",
	"Encoder",
	"Decoder",
	"Router",
	"Dispatcher",
	"Listener",
	"Observer",
	"Runner",
	"Locator",
	"Client",
	"Service",
	"Factory",
	"Builder",
	"Provider",
	"Loader",
	"Fetcher",
	RESOLVER_SUFFIX,
	"Generator",
	"Calculator",
] as const;
export const READONLY_BUILTIN_TYPES: ReadonlySet<string> = new Set(["ReadonlyArray", "ReadonlyMap", "ReadonlySet"]);
export const UNDEFINED_TYPE_NAME = "undefined";
export const SHARED_PARAMETER_REFERENCE_KIND = "reference";
export const TYPESCRIPT_ARRAY_TYPE_NAME = "Array";
export const MAX_CALLABLE_CHARACTERS = 100;
export const MAX_FUNCTION_LINES = 15;
export const MIN_FILE_LINES = 15;
export const MAX_FILE_LINES = 500;
export const MIN_REVIEW_LINES = 20;
export const MAX_REVIEW_LINES = 30;
export const REVIEW_FINDING_TARGET = 10;
export const MAX_FUNCTION_ARGUMENTS = 5;
export const MAX_CALLABLE_NESTING_DEPTH = 3;
export const MAX_CALLABLE_BRANCHES = 10;
export const MAX_COMPOSITION_DEPTH = 3;
export const MAX_CONSTRUCTOR_DEPENDENCIES = 5;
export const MAX_IMPORT_FAN_OUT = 20;
export const MODULE_CACHE_KEY_SEPARATOR = "\u0000";
export const MODULE_CACHE_DISK_SCOPE = "disk";
export const MODULE_CACHE_SNAPSHOT_SCOPE = "snapshot";
export const SHARED_MODULE_CACHES = new WeakMap<
	SourceFileResolverContract,
	WeakMap<ProjectSourceIOContract, TypeScriptModuleCache>
>();
export const IMPORT_KINDS = new Set([ts.SyntaxKind.ImportDeclaration, ts.SyntaxKind.ImportEqualsDeclaration]);
export const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".mts", ".cts", ".py"]);
export const IGNORED_DIRECTORIES = new Set(["node_modules", "dist", "build", "coverage"]);
export const PROJECT_PREFIXES = ["packages/", "scripts/", "tools/", "tests/"];
export const INSTANCE_PROPERTY_SIDE: TypeScriptPropertySide = "instance";
export const STATIC_PROPERTY_SIDE: TypeScriptPropertySide = "static";
export const VISIBILITY_MODIFIERS = [
	ts.SyntaxKind.PublicKeyword,
	ts.SyntaxKind.ProtectedKeyword,
	ts.SyntaxKind.PrivateKeyword,
];
export const TEMPORAL_FIELD_READ_EFFECT = { read: true, write: false };
export const TEMPORAL_FIELD_WRITE_EFFECT = { read: false, write: true };
export const TEMPORAL_FIELD_READ_WRITE_EFFECT = { read: true, write: true };
export const JEST_DESCRIBE_NAME = "describe";
export const JEST_BEFORE_EACH_NAME = "beforeEach";
export const TYPESCRIPT_TYPE_PREFIX = "TypeScript";
export const EXTERNAL_ADAPTER_PROTOCOL_NAMES: ReadonlySet<string> = new Set([
	"ModuleBindingAdapterProtocol",
	"TypeScriptAstCallableDeclarationAdapterProtocol",
	"TypeScriptAstControlStatementAdapterProtocol",
	"TypeScriptAstExpressionLiteralAdapterProtocol",
	"TypeScriptAstExpressionShapeAdapterProtocol",
	"TypeScriptAstExpressionWrapperAdapterProtocol",
	"TypeScriptAstLoopStatementAdapterProtocol",
	"TypeScriptAstMemberDeclarationAdapterProtocol",
	"TypeScriptAstMetadataAdapterProtocol",
	"TypeScriptAstNamedDeclarationAdapterProtocol",
	"TypeScriptAstTypeNodeAdapterProtocol",
	"TypeScriptBindingAnalysisAdapterProtocol",
	"TypeScriptModuleAdapterProtocol",
	"TypeScriptModuleAnalysisAdapterProtocol",
	"TypeScriptModuleCallableDeclarationAdapterProtocol",
	"TypeScriptModuleDeclarationStructureAdapterProtocol",
	"TypeScriptModuleExpressionConstructionAdapterProtocol",
	"TypeScriptModuleExpressionShapeAdapterProtocol",
	"TypeScriptModuleImportAdapterProtocol",
	"TypeScriptModuleMemberDeclarationAdapterProtocol",
	"TypeScriptModuleStatementAdapterProtocol",
	"TypeScriptModuleSyntaxAdapterProtocol",
	"TypeScriptModuleTraversalAdapterProtocol",
]);
export const JEST_AFTER_EACH_NAME = "afterEach";
export const JEST_BEFORE_ALL_NAME = "beforeAll";
export const JEST_AFTER_ALL_NAME = "afterAll";
export const JEST_GLOBALS_MODULE = "@jest/globals";
export const JEST_BEFORE_TESTS_NAME = "beforeTests";
export const JEST_TEAR_DOWN_NAME = "tearDown";
export const JEST_TEST_NAMES = ["test", "it"] as const;
export const JEST_MODIFIER_NAMES = ["only", "skip", "concurrent", "fails", "failing", "todo", "each"] as const;
export const JEST_SHARED_MUTATION_METHODS = new Set(["add", "delete", "push", "set", "update"]);
export const JEST_ANY = "any";
export const JEST_ANY_VALUES = new Set(["any", "anything"]);
export const JEST_SHAPES = new Set(["toEqual", "toStrictEqual"]);
export const JEST_PROPERTY = "toHaveProperty";
export const JEST_DEFINED = "toBeDefined";
export const JEST_EXCEPTIONS = new Set([
	"toThrow",
	"toThrowError",
	"toThrowErrorMatchingSnapshot",
	"toThrowErrorMatchingInlineSnapshot",
]);
export const JEST_INSTANCE = "toBeInstanceOf";
export const JEST_OBJECT = "objectContaining";
export const TYPESCRIPT_OBJECT_STRING_METHOD = "toString";
export const TYPESCRIPT_OBJECT_OWN_PROPERTY_METHOD = "hasOwnProperty";
export const TYPESCRIPT_SAFE_OBJECT_METHOD_NAMES: ReadonlySet<string> = new Set([
	TYPESCRIPT_OBJECT_STRING_METHOD,
	TYPESCRIPT_OBJECT_OWN_PROPERTY_METHOD,
]);
export const DOCUMENTATION_FUNCTIONS_MODULE_NAME = "functions";
export const MIN_ARGUMENT_USES = 1;
export const MIN_SHARED_METHODS = 3;
export const MIN_USAGE_FILES = 1;
export const MIN_PER_DIRECTORY = 3;
export const MAX_PER_DIRECTORY = 40;
export const MAX_SOURCE_SUBDIRECTORIES = 10;
export const MIN_DIRECTORY_CLASSES = 3;
export const MAX_DIRECTORY_CLASSES = 15;

export const REVIEW_STAGES: readonly ReviewStageDefinition[] = [
	{
		id: "boundaries",
		prefix: "review-boundaries-",
		focus: "SOLID, GRASP, separation of concerns, cohesion, coupling, and dependency direction.",
		document: REVIEW_BOUNDARIES_DOCUMENT,
	},
	{
		id: "data-lifecycle",
		prefix: "review-data-lifecycle-",
		focus: "state transitions, ownership, mutation, error handling, and observable behavior.",
		document: REVIEW_DATA_LIFECYCLE_DOCUMENT,
	},
	{
		id: "algorithms",
		prefix: "review-algorithms-",
		focus: "repeated work, unnecessary traversal, scalability risks, and concrete optimization opportunities.",
		document: REVIEW_ALGORITHMS_DOCUMENT,
	},
	{
		id: "tests",
		prefix: "review-tests-",
		focus: "missing important coverage, duplicated stronger invariants, and obsolete tests causing maintenance risk.",
		document: REVIEW_TESTS_DOCUMENT,
	},
	{
		id: "abstractions",
		prefix: "review-abstractions-",
		focus: "domain objects and abstractions that clarify ownership or remove real complexity.",
		document: REVIEW_ABSTRACTIONS_DOCUMENT,
	},
];
export const AI_CODE_GUARD_DIRECTORY = ".ai-code-guard";
export const GITIGNORE_FILE_NAME = ".gitignore";
export const GITIGNORE_PROBE_NAME = ".gitignore-probe";
export const TYPESCRIPT_LANGUAGE: AstLanguage = "typescript";
export const PYTHON_LANGUAGE = "python";
export const PYTHON_SOURCE_EXTENSION = ".py";
export const PYTHON_COLLECTIONS_MODULE = "collections";
export const PYTHON_PROJECT_CONFIGURATION_FILE = "pyproject.toml";
export const NODE_MODULES_DIRECTORY = "node_modules";
export const TESTS_DIRECTORY_PREFIX = "tests/";
export const TESTS_DIRECTORY_FRAGMENT = "/tests/";
export const DUNDER_TESTS_DIRECTORY_PREFIX = "__tests__/";
export const DUNDER_TESTS_DIRECTORY_FRAGMENT = "/__tests__/";
export const DUNDER_TESTS_DIRECTORY_NAME = "__tests__";
export const TYPESCRIPT_PROTOTYPE_NAME = "prototype";
export const PYTHON_CLASSVAR_NAME = "ClassVar";
export const CLI_ENTRY = "src/core/cli.ts";
export const PYTHON_PACKAGE_SUFFIX = "/__init__.py";
export const PYTHON_PACKAGE_MARKER = "__init__.py";
export const CODING_LINT_PATH_PREFIX = "tools/coding-lint/";
export const FUNCTION_MODULE_NAMES: ReadonlySet<string> = new Set(["functions.ts", "functions.tsx", "functions.py"]);
export const TYPESCRIPT_INDEX_MODULE = "index.ts";
export const PYTHON_INDEX_MODULE = "index.py";
export const PROTOCOL_NAME_PREFIX = "prot";
export const TYPESCRIPT_METADATA_STAGE_PREFIX = "startup.project-context.source-records.record-construction.metadata";
export const TYPESCRIPT_FUNCTIONS_STAGE = "startup.project-context.source-records.record-construction.functions";
export const TYPESCRIPT_SOURCE_FILE_MISSING_NAME_ERROR = "TypeScript source file has no file name.";
export const ADAPTER_PROTOCOL_SUFFIX = "AdapterProtocol";
export const ERROR_CLASS_NAMES: ReadonlySet<string> = new Set(["Error", "Exception", "BaseException", "ValueError"]);
export const INITIALIZED_REFERENCE_STATE = "initialized";
export const INITIALIZING_REFERENCE_STATE = "initializing";
export const PYTHON_CALLABLE_TYPE_PREFIX = "Callable[[";
export const CALLABLE_TYPE_NAME = "Callable";
export const CALLABLE_BODY_KIND_UNSUPPORTED = "unsupported";
export const CALLABLE_BODY_KIND_EXPRESSION = "expression";
export const CALLABLE_BODY_KIND_DECLARATION = "declaration";
export const TYPE_SCRIPT_CALLABLE_BODY_KINDS = [
	ts.SyntaxKind.FunctionDeclaration,
	ts.SyntaxKind.FunctionExpression,
	ts.SyntaxKind.ArrowFunction,
	ts.SyntaxKind.MethodDeclaration,
	ts.SyntaxKind.Constructor,
	ts.SyntaxKind.GetAccessor,
	ts.SyntaxKind.SetAccessor,
] as const;
export const PYTHON_BRIDGE_DIRECTORY = "src/python-bridge";
export const TYPESCRIPT_CACHE_OWNER = "typescript";
export const TYPESCRIPT_JSX_SOURCE_KIND = "typescript-jsx";
export const PACKAGE_MANIFEST_FILE = "package.json";
export const PYTHON_REQUIREMENTS_FILE = "requirements.txt";
export const TYPESCRIPT_CONFIG_FILE = "tsconfig.json";
export const ERROR_GROUPING_RULE_ID = "exception-grouping";
export const TOP_LEVEL_CLASSES_RULE_ID = "top-level-classes";
export const CONTRACT_FIELDS_RULE_ID = "contract-fields";
export const COLLECTION_TYPE_NAMES: ReadonlySet<string> = new Set([
	"Map",
	"ReadonlyMap",
	"Set",
	"ReadonlySet",
	"WeakMap",
	"WeakSet",
]);
export const PLACEMENT_DIAGNOSTIC_GUIDANCE = "Do not place the module in a directory ignored by Git.";
export const IMPLEMENTATION_RELATION: SourceReferenceRelation = "implementation";
export const MODULE_CLASS_KIND = "class";
export const MODULE_INTERFACE_KIND = "interface";
export const MODULE_PROTOCOL_KIND = "protocol";
export const MODULE_TYPE_KIND = "type";
export const MODULE_CONSTANT_KIND = "constant";
export const PROPERTY_HELPER_KIND = "property";
export const MODULE_VARIABLE_KIND = "variable";
export const TYPE_FIELD_SYMBOL_KIND = "type_field";
export const MODULE_ROOT_KIND = "root";
export const PRIVATE_VISIBILITY = "private";
export const PROTECTED_VISIBILITY = "protected";
export const ANONYMOUS_CLASS_NAME = "<anonymous>";
export const PUBLIC_FIELD_KIND = "public field";
export const TYPE_ALIAS_KIND = "type_alias";
export const RESPONSIBILITIES_PREFIX = "Responsibilities:";
export const REPORT_MARKDOWN_HEADER = "| Category | Rule | Problems | Files |";
export const REPORT_MARKDOWN_DIVIDER = "| --- | --- | ---: | ---: |";
export const TWO_COLUMN_MARKDOWN_DIVIDER = "| --- | ---: |";
export const EMPTY_REPORT_MARKDOWN_ROW = "| — | 0 | 0 |";
export const NORMALIZED_AST_CACHE_KEY = "normalized";
export const IGNORED_DIRS = new Set([
	AI_CODE_GUARD_DIRECTORY,
	".git",
	"dist",
	"node_modules",
	"coverage",
	"__pycache__",
	".venv",
	".tox",
]);
export const REPORTING_MODULE_URL = import.meta.url;
export const PROJECT_ENTRY_POINTS_CACHE_KEY = "project-entry-points";
export const FUNCTIONS_FILE_TYPE_DECLARATION_RULE = "functions-file-type-declaration";
export const NODE_EXECUTABLE_SHEBANG = "#!/usr/bin/env node";
export const BUILTIN_CONSTRUCTORS = new Set([
	"AbortController",
	"Date",
	"Error",
	"Map",
	"MutationObserver",
	"Path",
	"Promise",
	"RegExp",
	"Set",
	"URL",
	"WeakMap",
	"WeakSet",
]);
export const PYTHON_REFLECTION_CALLS = ["isinstance", "getattr", "setattr", "callable"] as const;
export const PYTHON_ONLY_REFLECTIONS = new Set(["isinstance", "callable"]);
export const PYTHON_TYPE_CALL = "type(";
export const PYTHON_ABSTRACT_METHOD = "abstractmethod";
export const TYPESCRIPT_SCANNER_STAGE = "file-analysis.typescript.scanner-execution";

export const RESPONSIBILITY_ACTION_WORDS = new Set(
	"accept accepts accepted accepting apply applies applied applying build builds built building call calls called calling capture captures captured capturing check checks checked checking classify classifies classified classifying close closes closed closing create creates created creating ensure ensures ensured ensuring execute executes executed executing extract extracts extracted extracting find finds found finding handle handles handled handling hide hides hid hidden hiding identify identifies identified identifying initialize initializes initialized initializing inspect inspects inspected inspecting install installs installed installing load loads loaded loading log logs logged logging match matches matched matching normalize normalizes normalized normalizing observe observes observed observing open opens opened opening parse parses parsed parsing poll polls polled polling prepare prepares prepared preparing provide provides provided providing read reads reading record records recorded recording refresh refreshes refreshed refreshing register registers registered registering remove removes removed removing render renders rendered rendering resolve resolves resolved resolving restore restores restored restoring route routes routed routing run runs ran running select selects selected selecting send sends sent sending serialize serializes serialized serializing set sets setting show shows showed shown showing split splits splitting start starts started starting store stores stored storing submit submits submitted submitting traverse traverses traversed traversing validate validates validated validating wait waits waited waiting write writes wrote written writing return returns returned returning add adds added adding activate activates activated activating adapt adapts adapted adapting append appends appended appending assemble assembles assembled assembling assert asserts asserted asserting attach attaches attached attaching ask asks asked asking calculate calculates calculated calculating clean cleans cleaned cleaning collect collects collected collecting compare compares compared comparing confirm confirms confirmed confirming configure configures configured configuring construct constructs constructed constructing coordinate coordinates coordinated coordinating convert converts converted converting copy copies copied copying decode decodes decoded decoding deduplicate deduplicates deduplicated deduplicating delete deletes deleted deleting describe describes described describing destroy destroys destroyed destroying detect detects detected detecting discover discovers discovered discovering dispatch dispatches dispatched dispatching exercise exercises exercised exercising expose exposes exposed exposing fetch fetches fetched fetching filter filters filtered filtering format formats formatted formatting generate generates generated generating get gets got getting hold holds held holding locate locates located locating map maps mapped mapping merge merges merged merging navigate navigates navigated navigating process processes processed processing project projects projected projecting propagate propagates propagated propagating reject rejects rejected rejecting release releases released releasing use uses used using verify verifies verified verifying visit visits visited visiting walk walks walked walking wrap wraps wrapped wrapping preserve preserves preserved preserving persist persists persisted persisting manage manages managed managing clear clears cleared clearing suppress suppresses suppressed suppressing count counts counted counting retry retries retried retrying paginate paginates paginated paginating stop stops stopped stopping partition partitions partitioned partitioning enforce enforces enforced enforcing raise raises raised raising escape escapes escaped escaping simulate simulates simulated simulating trigger triggers triggered triggering update updates updated updating replace replaces replaced replacing require requires required requiring reset resets resetting represent represents represented representing save saves saved saving scan scans scanned scanning search searches searched searching serve serves served serving sort sorts sorted sorting strip strips stripped stripping synchronize synchronizes synchronized synchronizing track tracks tracked tracking transform transforms transformed transforming".split(
		" ",
	),
);
export const RESPONSIBILITY_NOUN_WORDS = new Set(
	"adapted adds call calls return scan check checks checking compare compared copies copying count counts decoding discovered dispatch filtering formatting handling hidden loading map mapping match matched matches matching merge merging parsed parsing process processing project reading record recorded recording records register rendered rendering represented represents require reset routing scanning search split start starts suppressed tracking traverse traversing unregistered update wrapped wrapping writing query queries".split(
		" ",
	),
);
export const RESPONSIBILITY_ACTION_EXTENSIONS = new Set([
	"list",
	"lists",
	"listed",
	"listing",
	"query",
	"queries",
	"queried",
	"querying",
	"toggle",
	"toggles",
	"toggled",
	"toggling",
	"unregister",
	"unregisters",
	"unregistered",
	"unregistering",
]);
export const RESPONSIBILITY_CONDITION_WORDS = new Set(
	"a an the whether if when that is are was were be been being has have had does do did can could should must may might".split(
		" ",
	),
);
export const EMPTY_AST_NODE_VERIFIERS = [] as const;
export const EMPTY_PATH_MESSAGE = "AST verifier paths must contain at least one predicate.";
export const PROPERTY_DECORATOR_NAMES = ["property", "cached_property"];
export const PYTHON_SETUP_NAMES = new Set([
	"setUp",
	"asyncSetUp",
	"setUpClass",
	"asyncSetUpClass",
	"setUpModule",
	"asyncSetUpModule",
	"tearDown",
	"asyncTearDown",
	"tearDownClass",
	"asyncTearDownClass",
	"tearDownModule",
	"asyncTearDownModule",
	"setup_method",
	"setup_class",
	"setup_module",
	"setup_function",
	"teardown_method",
	"teardown_class",
	"teardown_module",
	"teardown_function",
]);
export const PYTEST_MODULE_NAMES = new Set(["pytest", "pytest_asyncio"]);
export const PYTEST_FIXTURE_NAME = "fixture";
export const PYTEST_USEFIXTURES_NAME = "usefixtures";
export const PYTHON_TEST_CALLABLE_PREFIX = "test_";
export const PYTHON_EXPAND_DECORATOR = "expand";
export const PYTHON_SELF_PARAMETER = "self";
export const PYTHON_CLASS_PARAMETER = "cls";
export const AUTOUSE_OPTION = "autouse";
export const PYTHON_PARAMETRIZE_DECORATOR = "parametrize";
export const PYTHON_RESOLVED_STATUS = "resolved";
export const PYTHON_UNRESOLVED_STATUS = "unresolved";
export const PYTHON_FOUND_STATUS = "found";
export const PYTHON_MISSING_STATUS = "missing";
export const PYTEST_MARK_NAME = "pytestmark";
