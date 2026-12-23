import { join } from "node:path";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { FileAnalysisCache } from "src/linting/orchestration/runtime/file_linting/worker_coordination/file_analysis_cache";
import type { NodePathAdapter } from "src/node_path_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import type { CacheFixtureBuilder } from "tests/bridge/ts/runner/orchestration/runtime/cache_fixture_builder";
import type { FileAnalysisCacheWorkspace } from "tests/bridge/ts/runner/orchestration/runtime/file-analysis-cache-workspace";

/** Responsibilities: _file cache locality_, _scenario fixture ownership_. **/
export class FileAnalysisCacheLocalityScenario {
	private readonly _fixture: FileAnalysisCacheWorkspace;
	private readonly _path_adapter: NodePathAdapter;

	/** Responsibilities: _packaged runtime fixture_. **/
	private write_runtime(): void {
		const bundle_directory = join(this._fixture._root, "dist");
		this._fixture._file_io.create_directory(bundle_directory);
		this._fixture._file_io.file(join(bundle_directory, "cli.mjs")).write_text("export const runtime = 1;\n");
		this._fixture._file_io
			.file(join(bundle_directory, "typescript_file_worker_entry.mjs"))
			.write_text("export const worker = 1;\n");
	}

	/** Responsibilities: _cache identity creation_. **/
	private identity(): ProjectAnalysisIdentity {
		return new ProjectAnalysisIdentity(
			this._fixture._file_io,
			new NodeCryptoAdapter(),
			this._path_adapter,
			this._fixture._root,
		);
	}

	/** Responsibilities: _runtime cache creation_. **/
	private file_cache(identity: ProjectAnalysisIdentity): FileAnalysisCache {
		return new FileAnalysisCache(
			{
				repo_root: this._fixture._root,
				analysis_identity: identity,
				context_identity: identity.analyzer(),
				file_io: this._fixture._file_io,
				source_io: this._fixture._source_io,
				typescript: this._fixture._typescript,
			},
			this._path_adapter,
		);
	}

	/** Responsibilities: _scenario fixture construction_. **/
	public constructor(fixtures: CacheFixtureBuilder, file_io: InMemoryFileIO, path_adapter: NodePathAdapter) {
		this._fixture = fixtures.create(file_io);
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _single-file change cache result_. **/
	public after_changing_one_source(): { changed_file_cached: boolean; untouched_file_cached: boolean } {
		const second_file = join(this._fixture._root, "second.ts");
		const other_directory = join(this._fixture._root, "other");
		this._fixture._file_io.create_directory(other_directory);
		const second_text = "export const second = 1;\n";
		this._fixture.write_source(second_file, second_text);
		this.write_runtime();
		const first_cache = this.file_cache(this.identity());
		first_cache.write({ file: this._fixture._file, text: this._fixture._text, ignored: false }, [
			this._fixture._violation,
		]);
		first_cache.write({ file: second_file, text: second_text, ignored: false }, [this._fixture._violation]);
		this._fixture.write_source(join(other_directory, "unrelated.ts"), "export const unrelated = 1;\n");
		const changed_text = "export const value = 2;\n";
		this._fixture.write_source(this._fixture._file, changed_text);
		const updated_cache = this.file_cache(this.identity());
		return {
			changed_file_cached: updated_cache.cached_violations({
				file: this._fixture._file,
				text: changed_text,
				ignored: false,
			}).available,
			untouched_file_cached: updated_cache.cached_violations({ file: second_file, text: second_text, ignored: false })
				.available,
		};
	}
}
