import { NODE_ENV_VARIABLE } from "src/core/constants";
import { ProjectLintExecution } from "src/core/lint-run/project_lint_execution";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CompleteCacheCliFixture } from "tests/bridge/ts/core/complete-cache-cli-fixture";
import type {
	CacheMissLimitResult,
	CacheRecordState,
	CallableCacheMissExecution,
	CallableCompleteCacheFixtureAction,
	EditedSourceMissLimitResult,
} from "tests/core/lint-run/complete-cache-cli-cold-miss-types";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";

/** Responsibilities: _fixture lifecycle_, _cache miss execution_, _cache state observation_. **/
export class CompleteCacheCliColdMissScenario {
	/** Responsibilities: _complete cache fixture creation_. **/
	private create_fixture(): CompleteCacheCliFixture {
		return new CompleteCacheCliFixture(
			new InMemoryFileIO(),
			new TypeScriptSourceFileCache(),
			new PythonImportFileIndex(new NodePathAdapter()),
			new ProjectContextAdapterFixture(new NodeCryptoAdapter(), new NodePathAdapter(), new TypeScriptAstAdapters()),
		);
	}

	/** Responsibilities: _scenario environment and cleanup_. **/
	private async with_fixture<Result>(action: CallableCompleteCacheFixtureAction<Result>): Promise<Result> {
		process.env[NODE_ENV_VARIABLE] = "production";
		const fixture = this.create_fixture();
		try {
			return action(fixture);
		} finally {
			await fixture.close();
			process.env[NODE_ENV_VARIABLE] = "test";
		}
	}

	/** Responsibilities: _cache record state_. **/
	private cache_state(fixture: CompleteCacheCliFixture): CacheRecordState {
		return {
			cache_record_exists: fixture.cache_record_exists(),
			file_cache_record_count: fixture.file_cache_record_count(),
		};
	}

	/** Responsibilities: _execution failure observation_. **/
	private failure_message(execute: CallableCacheMissExecution): string {
		try {
			execute();
			return "";
		} catch (error) {
			return String(error);
		}
	}

	/** Responsibilities: _cold cache miss detection_. **/
	public cold_execution_has_cache_miss(): Promise<boolean> {
		return this.with_fixture((fixture) => {
			const timer = new LintStageTimer();
			const execution = new ProjectLintExecution(fixture.execution_options(timer));
			execution.run();
			return timer
				.cache_statistics()
				.some((statistic) => statistic.cache_name === "Complete lint result" && statistic.misses === 1);
		});
	}

	/** Responsibilities: _cold cache miss policy_. **/
	public cold_miss_limit_result(): Promise<CacheMissLimitResult> {
		return this.with_fixture((fixture) => {
			const execution = new ProjectLintExecution(fixture.execution_options_with_miss_limit(new LintStageTimer(), 10));
			const failure_message = this.failure_message(() => execution.run());
			return {
				failure_message,
				cache_record_exists: fixture.cache_record_exists(),
				file_cache_record_count: fixture.file_cache_record_count(),
			};
		});
	}

	/** Responsibilities: _edited source miss policy_. **/
	public edited_source_miss_limit_result(): Promise<EditedSourceMissLimitResult> {
		return this.with_fixture((fixture) => {
			fixture.add_project_sources(10);
			const initial_execution = new ProjectLintExecution(fixture.execution_options(new LintStageTimer()));
			initial_execution.run();
			const initial_cache_state = this.cache_state(fixture);
			fixture.set_source("export const value = 2;\n");
			fixture.set_additional_source(0, "export const value_0 = 3;\n");
			const edited_execution = new ProjectLintExecution(
				fixture.execution_options_with_miss_limit(new LintStageTimer(), 10),
			);
			const failure_message = this.failure_message(() => edited_execution.run());
			return { failure_message, initial_cache_state, final_cache_state: this.cache_state(fixture) };
		});
	}

	/** Responsibilities: _directory topology miss preservation_. **/
	public added_source_miss_limit_result(stage_timer: LintStageTimer): Promise<EditedSourceMissLimitResult> {
		return this.with_fixture((fixture) => {
			const initial_execution = new ProjectLintExecution(fixture.execution_options(new LintStageTimer()));
			initial_execution.run();
			const initial_cache_state = this.cache_state(fixture);
			fixture.add_project_sources(1);
			const limited_execution = new ProjectLintExecution(
				fixture.execution_options_with_miss_limit(stage_timer, 10),
			);
			const failure_message = this.failure_message(() => limited_execution.run());
			return { failure_message, initial_cache_state, final_cache_state: this.cache_state(fixture) };
		});
	}
}
