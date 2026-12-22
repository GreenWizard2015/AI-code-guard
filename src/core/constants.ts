import { CLI_ENTRY } from "src/constants";
import {
	MODULE_CLASS_KIND,
	MODULE_CONSTANT_KIND,
	MODULE_TYPE_KIND,
	MODULE_VARIABLE_KIND,
	PUBLIC_FIELD_KIND,
} from "src/constants";

export const SKIPPED_PATH_PARTS = ["/dist/", "/node_modules/", "/coverage/", "/__pycache__/", "/.venv/", "/.tox/"];
export const AST_ANALYSIS_CACHE_VERSION = 16;
export const FILE_ANALYSIS_CACHE_VERSION = 2;
export const FILE_ANALYSIS_CACHE_NAME = "File analysis";
export const GLOBAL_ANALYSIS_CACHE_VERSION = 2;
export const LINT_EXECUTION_CACHE_VERSION = 3;
export const CACHE_DIRECTORY = "cache";
export const CACHE_DIRECTORY_ENTRY_KIND = "directory";
export const LINT_EXECUTION_CACHE_DIRECTORY = "lint-execution";
export const LINT_EXECUTION_CACHE_FILE = "lint-result.json";
export const MINIMUM_AGENT_BATCH_SIZE = 10;
export const PROCESS_EXIT_TERMINATION_KIND = "process-exit";
export const CLI_ENTRY_FILE = process.argv[1];
export const IS_CLI_ENTRY =
	process.argv.length >= 2 &&
	CLI_ENTRY_FILE !== undefined &&
	(CLI_ENTRY_FILE.endsWith(CLI_ENTRY) || CLI_ENTRY_FILE.endsWith("dist/cli.mjs"));
export const INVALID_AGENT_BATCH_SIZE_MESSAGE = "Invalid --batch-size value for agent packages: expected at least 10.";
export const CACHE_INPUT_STABILITY_ATTEMPTS = 3;
export const INPUT_TOPOLOGY_CHANGED_MESSAGE =
	"Lint input topology changed while preparing the complete-analysis cache.";
export const CACHE_INPUT_CONFIRMATION_STAGE = "startup.cache-input-confirmation";
export const NODE_ENV_VARIABLE = "NODE_ENV";
export const PATH_ENV_VARIABLE = "PATH";
export const COVERAGE_PARALLEL_MODE_ARGUMENT = "--parallel-mode";
export const COVERAGE_MODULE = "coverage";
export const COVERAGE_RUN_COMMAND = "run";
export const EMPTY_SOURCE_TEXTS: ReadonlyMap<string, string> = new Map<string, string>();

export const UNUSED_SYMBOL_KIND = {
	Class: MODULE_CLASS_KIND,
	Constant: MODULE_CONSTANT_KIND,
	Type: MODULE_TYPE_KIND,
	PublicField: PUBLIC_FIELD_KIND,
	ModuleVariable: MODULE_VARIABLE_KIND,
};
