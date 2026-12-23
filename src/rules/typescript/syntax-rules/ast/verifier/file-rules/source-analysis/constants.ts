import type { ImportedHelperProjectMarkerCache } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/process-analysis/types";
import type ts from "typescript";

export const NAME_HELPER_KIND = "name";
export const TEST_CALLBACK_RESOLVED = "callback";
export const TEST_CALLBACK_SHADOWED = "shadowed";
export const TEST_CALLBACK_MISSING = "missing";
export const PROCESS_GLOBAL_IDENTIFIER = "process";
export const GLOBAL_THIS_IDENTIFIER = "globalThis";
export const PROMISE_GLOBAL_IDENTIFIER = "Promise";
export const PROMISE_RESOLVE_METHOD = "resolve";
export const GET_BUILTIN_MODULE_METHOD = "getBuiltinModule";
export const PROJECT_MARKER_CACHES = new WeakMap<
	ReadonlyMap<string, ts.SourceFile>,
	ImportedHelperProjectMarkerCache
>();
