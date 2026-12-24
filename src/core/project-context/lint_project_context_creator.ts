import { ContextSourceRecordSet } from "src/core/context/context_source_record_set";
import type { TypeScriptSourceFileCacheAdapterProtocol } from "src/core/context/type_script_source_file_cache_types";
import type { ContextSourceRecordSetContract } from "src/core/context/types";
import { ProjectSourcePreparation } from "src/core/lint-run/project_source_preparation";
import { LintProjectContextStore } from "src/core/project-context/lint_project_context_store";
import { ProjectTextSnapshot } from "src/core/project-context/project_text_snapshot";
import type {
	LintProjectContextCreatorOptions,
	LintProjectContextSnapshot,
	ProjectContextAssemblyOptions,
	ProjectContextSourcePreparationOptions,
	ProjectTextSnapshotOptions,
	SourceRecordCreationOptions,
} from "src/core/project-context/types";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { LintProjectContextRequest } from "src/project_analysis_types";
import type { PythonAstDataContract } from "src/python_protocols";
import type { LintProjectContextContract } from "src/shared_services_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { ContextSourceRecordsOptions } from "src/source_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NormalizedAstFile } from "src/types";

/** Responsibilities: _source language preparation_, _AST integration_, _project context assembly_. **/
export class LintProjectContextCreator {
	private readonly _source_record_factory: ContextSourceRecordSetContract;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _python_ast_parser: PythonAstDataContract;
	private readonly _ts_source_cache: TypeScriptSourceFileCacheAdapterProtocol;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _original source-record order restoration_. **/
	private ordered_source_records(
		files: readonly string[],
		records: readonly LintSourceRecordData[],
	): LintSourceRecordData[] {
		const records_by_file = new Map(records.map((record) => [record.absolute_path, record]));
		return files.map((file) => {
			const record = records_by_file.get(file);
			if (record === undefined) {
				throw new Error(`Source record is missing for ${file}.`);
			}
			return record;
		});
	}

	/** Responsibilities: _source record factory input_. **/
	private source_records(
		options: SourceRecordCreationOptions,
		selected_files: string[],
		python_file_asts: ReadonlyMap<string, NormalizedAstFile>,
	): LintSourceRecordData[] {
		const record_options: ContextSourceRecordsOptions = {
			repo_root: options.repo_root,
			project_files: options.files,
			files: selected_files,
			texts: options.texts,
			source_files: options.source_files,
			python_file_asts,
			stage_timer: options.stage_timer,
			virtual_project: options.virtual_project,
			source_io: options.source_io,
		};
		return this._source_record_factory.source_records(record_options);
	}

	/** Responsibilities: _language source record assembly_. **/
	private assemble_source_records(options: ProjectContextAssemblyOptions): LintSourceRecordData[] {
		const { files, source_files } = options;
		let completed = false;
		try {
			const typescript_files = files.filter((file) => source_files.has(file));
			const python_files = files.filter((file) => !source_files.has(file));
			const prepared_typescript_records = this.source_records(options, [...typescript_files], new Map());
			const python_file_asts = options.source_preparation.complete_python_ast(options.python_batch);
			const python_records = this.source_records(options, python_files, python_file_asts);
			completed = true;
			return this.ordered_source_records(files, [...prepared_typescript_records, ...python_records]);
		} finally {
			if (!completed) {
				options.python_batch.source_files.cancel_source_ast(options.python_batch.batch);
			}
		}
	}

	/** Responsibilities: _project context assembly_. **/
	private project_context(
		assembly: ProjectContextAssemblyOptions,
		source_io: ProjectSourceIOContract,
	): LintProjectContextContract {
		const { files, stage_timer } = assembly;
		const sources = stage_timer.measure("startup.project-context.source-records", () =>
			this.assemble_source_records(assembly),
		);
		const statistics = this._source_record_factory.statistics(files, assembly.typescript_parses);
		return stage_timer.measure(
			"startup.project-context.context-store",
			() => new LintProjectContextStore(sources, statistics, source_io),
		);
	}

	/** Responsibilities: _project source access_. **/
	private snapshot_source_io(
		virtual_project: boolean,
		provided_texts: ReadonlyMap<string, string>,
		ignore_files: readonly string[],
	): ProjectSourceIOContract {
		if (virtual_project && provided_texts.size > 0) {
			const snapshot = new Map(provided_texts);
			for (const file of ignore_files) {
				if (snapshot.has(file)) {
					continue;
				}
				const source_available = this._source_io.source_available(file);
				if (source_available) {
					const source_text = this._source_io.source_text(file);
					snapshot.set(file, source_text);
				}
			}
			return new InMemoryProjectSourceIO(snapshot, this._path_adapter);
		}
		return this._source_io;
	}

	/** Responsibilities: _project context source preparation_. **/
	private project_context_options(options: ProjectContextSourcePreparationOptions): ProjectContextAssemblyOptions {
		const preparation = new ProjectSourcePreparation({
			files: options.files,
			texts: options.texts,
			repo_root: options.repo_root,
			path_adapter: this._path_adapter,
			stage_timer: options.stage_timer,
			virtual_project: options.virtual_project,
			python_ast_parser: this._python_ast_parser,
			ts_source_cache: this._ts_source_cache,
		});
		const python_batch = preparation.begin_python_ast();
		const prepared_typescript = preparation.typescript_source_files();
		return {
			...options,
			source_files: prepared_typescript.source_files,
			typescript_parses: prepared_typescript.parsed_file_total,
			python_batch,
			source_preparation: preparation,
		};
	}

	/** Responsibilities: _project text snapshot options_. **/
	private snapshot_options(request: LintProjectContextRequest): ProjectTextSnapshotOptions {
		const ignore_files = request.ignore_files;
		const source_io = this.snapshot_source_io(request.in_memory, request.source_texts, ignore_files);
		return {
			repo_root: request.repo_root,
			files: [...request.project_files],
			ignore_files,
			provided_texts: request.source_texts,
			configuration_snapshot_complete: request.configuration_snapshot_complete,
			stage_timer: request.stage_timer,
			virtual_project: request.in_memory,
			source_io,
			path_adapter: this._path_adapter,
			typescript: this._typescript,
		};
	}

	/** Responsibilities: _Python AST data ownership_, _project source identity_. **/
	public constructor(options: LintProjectContextCreatorOptions) {
		this._source_record_factory = new ContextSourceRecordSet({
			node_runtime_adapter: options.node_runtime_adapter,
			analysis_identity: options.analysis_identity,
			project_context_adapters: options.project_context_adapters,
			type_node_adapter: options.type_node_adapter,
			traversal_adapter: options.project_context_adapters.traversal_adapter,
			file_io: options.file_io,
			map_cache: options.map_cache,
			registry_constructor: options.registry_constructor,
		});
		this._source_io = options.source_io;
		this._python_ast_parser = options.python_ast_parser;
		this._ts_source_cache = options.ts_source_cache;
		this._path_adapter = options.project_context_adapters.node_path_adapter;
		this._typescript = options.project_context_adapters.typescript_ast_adapters.typescript;
	}

	/** Responsibilities: _construction complete project context_. **/
	public snapshot(request: LintProjectContextRequest): LintProjectContextSnapshot {
		const snapshot_options = this.snapshot_options(request);
		const text_snapshot = new ProjectTextSnapshot(snapshot_options);
		const texts = text_snapshot.project_texts();
		return {
			repo_root: request.repo_root,
			files: request.project_files,
			texts,
			stage_timer: request.stage_timer,
			virtual_project: request.in_memory,
			source_io: new InMemoryProjectSourceIO(texts, this._path_adapter),
		};
	}

	/** Responsibilities: _project context construction_. **/
	public lint_context(snapshot: LintProjectContextSnapshot): LintProjectContextContract {
		const { repo_root, files, texts, stage_timer, virtual_project, source_io } = snapshot;
		const context_options = this.project_context_options({
			repo_root,
			files: [...files],
			texts,
			stage_timer,
			virtual_project,
			source_io,
		});
		return this.project_context(context_options, source_io);
	}
}
