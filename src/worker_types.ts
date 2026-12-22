import type { MessagePort } from "node:worker_threads";

/** Responsibilities: _module loader binding names_. **/
export type LoaderBindings = {
	readonly factories: ReadonlySet<string>;
	readonly namespaces: ReadonlySet<string>;
	readonly requires: ReadonlySet<string>;
	readonly builtin_methods: ReadonlySet<string>;
	readonly process_objects: ReadonlySet<string>;
	readonly global_objects: ReadonlySet<string>;
};
export type MutableLoaderBindings = {
	factories: Set<string>;
	namespaces: Set<string>;
	requires: Set<string>;
	builtin_methods: Set<string>;
	process_objects: Set<string>;
	global_objects: Set<string>;
};

/** Responsibilities: _diagnostic scope categories_. **/
export type ScopeCategory = "file" | "folder" | "project";

/** Responsibilities: _worker timer values_. **/
export type TypeScriptWorkerTimer = { name: string; duration_ms: number };

/** Responsibilities: _worker violation values_. **/
export type TypeScriptWorkerViolation = {
	file: string;
	line: number;
	message: string;
	hint: string;
	rule_id: string;
	scope_category: ScopeCategory;
};

/** Responsibilities: _worker error details_. **/
export type TypeScriptWorkerErrorDetails = {
	name: string;
	message: string;
	stack: string;
};

/** Responsibilities: _worker output values_. **/
export type TypeScriptWorkerOutput = {
	ok: boolean;
	parsed_files: number;
	violations: TypeScriptWorkerViolation[];
	timers: readonly TypeScriptWorkerTimer[];
	error: string;
	stack: string;
};

/** Responsibilities: _worker parse sources_. **/
export type TypeScriptWorkerParseSource = { file: string; text: string };

/** Responsibilities: _worker parse snapshots_. **/
export type TypeScriptWorkerParseSnapshot = {
	sources: readonly TypeScriptWorkerParseSource[];
	enqueued_at_ms: number;
};

/** Responsibilities: _worker bootstrap input_. **/
export type TypeScriptWorkerBootstrapInput = {
	files: readonly string[];
	control: SharedArrayBuffer;
	port: MessagePort;
};

/** Responsibilities: _worker execution input_. **/
export type TypeScriptWorkerInput = {
	files: readonly string[];
	control: SharedArrayBuffer;
	port: MessagePort;
	snapshot: TypeScriptWorkerParseSnapshot;
};

