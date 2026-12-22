import type { CachePublicationConcurrentWriterFileIO } from "tests/bridge/ts/core/cache/cache_publication_concurrent_writer_file_io";
import type { FileAnalysisCacheWorkspace } from "tests/bridge/ts/runner/orchestration/runtime/file-analysis-cache-workspace";

/** Responsibilities: _reentrant cache scenario dependencies_. **/
export type GlobalAnalysisCacheReentrantWriterScenarioDependencies = {
	readonly file_io: CachePublicationConcurrentWriterFileIO;
	readonly fixture: FileAnalysisCacheWorkspace;
};
