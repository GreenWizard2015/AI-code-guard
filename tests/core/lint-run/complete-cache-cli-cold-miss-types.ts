import type { CompleteCacheCliFixture } from "tests/bridge/ts/core/complete-cache-cli-fixture";

export type CacheRecordState = { cache_record_exists: boolean; file_cache_record_count: number };

export type CacheMissLimitResult = {
	failure_message: string;
	cache_record_exists: boolean;
	file_cache_record_count: number;
};

export type EditedSourceMissLimitResult = {
	failure_message: string;
	initial_cache_state: CacheRecordState;
	final_cache_state: CacheRecordState;
};

export type CallableCacheMissExecution = () => void;
export type CallableCompleteCacheFixtureAction<Result> = (fixture: CompleteCacheCliFixture) => Result;
