import type { TypeScriptWorkerInput } from "src/worker_types";
import type { TypeScriptWorkerEntry } from "src/linting/orchestration/runtime/file_linting/type_script_worker_entry";

/** Responsibilities: _worker entry construction_. **/
export type CallableTypeScriptWorkerEntryFactory = (input: TypeScriptWorkerInput) => TypeScriptWorkerEntry;
