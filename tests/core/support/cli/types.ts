import type { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";

export type CommandLineOptionsProjectState = {
	root: string;
	io: InMemoryFileIO;
	source_texts: Map<string, string>;
	source_io: InMemoryProjectSourceIO;
};

export type IgnoredSourceCliOutcome = {
	review_failed: boolean;
	ignored_source_reported: boolean;
	report_written: boolean;
};

export type ReviewFailureWorkerObservation = {
	worker_captured: boolean;
	run_error_message: string;
	registry_entry_released: boolean;
	worker_exited: boolean;
};
