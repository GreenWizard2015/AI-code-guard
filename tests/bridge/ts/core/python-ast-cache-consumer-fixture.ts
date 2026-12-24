import { AstModel } from "src/core/ast_model";
import type { ProjectContextAdapters } from "src/core/context/types";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import type { LintStageTimer } from "src/lint_stage_timer";
import type { NodeUniqueTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstWorkerCapabilityContract } from "src/python_protocols";
import { AstDiskCacheFixture } from "tests/bridge/ts/core/ast-disk-cache-fixture";
import type { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { PythonCacheWorker } from "tests/bridge/ts/core/python-cache-worker";

/** Responsibilities: _cache consumer scenario_, _environment restoration_. **/
export class PythonAstCacheConsumerFixture {
	public readonly _project: AstDiskCacheFixture;
	public readonly _root: string;
	public readonly _file: string;
	public readonly _text: string;
	public readonly _second_worker: PythonCacheWorker;
	public readonly _ast: ReturnType<AstModel["empty_ast_file"]>;
	private readonly _default_stage_timer: LintStageTimer;
	private readonly _unique_token_adapter: NodeUniqueTokenAdapterProtocol;

	/** Responsibilities: _cache consumer initialization_. **/
	public constructor(
		file_io: InMemoryFileIO,
		default_stage_timer: LintStageTimer,
		adapters: Pick<ProjectContextAdapters, "node_crypto_adapter" | "unique_token_adapter" | "node_path_adapter">,
	) {
		this._project = new AstDiskCacheFixture(
			file_io,
			adapters.node_crypto_adapter,
			adapters.node_path_adapter,
			adapters.unique_token_adapter,
			"python-ast-cache-consumer",
		);
		this._default_stage_timer = default_stage_timer;
		this._unique_token_adapter = adapters.unique_token_adapter;
		this._root = this._project._root;
		this._file = this._project.path("module.py");
		this._text = "def broken(:\n    pass\n";
		this._project.write(this._file, this._text);
		const ast_model = new AstModel("python");
		const empty_ast = ast_model.empty_ast_file();
		this._ast = {
			...empty_ast,
			source: { ...empty_ast.source, parse_issues: [{ line: 0, message: "syntax error" }] },
		};
		this._second_worker = new PythonCacheWorker(this._ast);
	}

	/** Responsibilities: _warm-cache population_. **/
	public warm_cache(): void {
		const worker = new PythonCacheWorker(this._ast);
		const parser = new PythonAstData({
			worker: worker,
			analysis_identity: this._project._identity,
			default_stage_timer: this._default_stage_timer,
			split_batch_enabled: true,
			file_io: this._project._file_io,
			cache_enabled: true,
			path_adapter: this._project._path_adapter,
			crypto_adapter: this._project._crypto_adapter,
			unique_token_adapter: this._unique_token_adapter,
		});
		parser.batch_ast({
			texts: [this._text],
			stage_timer: this._default_stage_timer,
			stage_prefix: "python-bridge",
			files: [this._file],
			repo_root: this._root,
		});
	}

	/** Responsibilities: _cache consumer parser_. **/
	public parser(worker: PythonAstWorkerCapabilityContract): PythonAstData {
		return new PythonAstData({
			worker,
			analysis_identity: this._project._identity,
			default_stage_timer: this._default_stage_timer,
			split_batch_enabled: true,
			file_io: this._project._file_io,
			cache_enabled: false,
			path_adapter: this._project._path_adapter,
			crypto_adapter: this._project._crypto_adapter,
			unique_token_adapter: this._unique_token_adapter,
		});
	}
}
