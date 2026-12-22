import { randomUUID } from "node:crypto";
import { dirname, resolve } from "node:path";
import { NODE_ENV_VARIABLE } from "src/core/constants";
import type { LintRunConfiguration } from "src/core/lint_run_configuration";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import type { PythonAstBridgeOptions } from "src/core/python-ast/types";
import { NodeFileIO } from "src/io/node_file_io";
import type { IOContract } from "src/io/protocols";
import type { LintReportMode } from "src/lint_execution_types";
import type { LintReportOptions } from "src/lint_execution_types";
import { LintStageTimer } from "src/lint_stage_timer";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type { PythonAstWorkerCapabilityContract } from "src/python_protocols";
import type { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { FixtureLintConfigurationFactory } from "tests/core/fixture_lint_configuration_factory";
import { FixtureLintRequestBuilder } from "tests/core/fixture_lint_request_builder";
import { ProjectSourceFixture } from "tests/core/project_source_fixture";
import type { ProjectContextAdapterAssemblyAdapterProtocol } from "tests/core/types";
import type { CallableLintRequest, CallablePathAction, Fixture } from "tests/core/types";

/** Responsibilities: _in-memory project fixtures_, _lint execution fixtures_, _AST fixtures_. **/
export class TestFixture {
	private readonly placement_fixture_prefix = "module-placement-";
	private readonly _python_ast_workers: WeakMap<TestFixture, PythonAstWorkerCapabilityContract>;
	private readonly _adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol;
	public readonly _ast_nodes: FixtureAstMapper;
	public readonly _project_source: ProjectSourceFixture;

	/** Responsibilities: _shared bridge worker initialization_. **/
	private active_python_ast_worker(): PythonAstWorkerCapabilityContract {
		const existing_worker = this._python_ast_workers.get(this);
		if (existing_worker !== undefined) {
			return existing_worker;
		}
		const worker = this.lint_configuration().active_worker_session().worker();
		this._python_ast_workers.set(this, worker);
		return worker;
	}

	/** Responsibilities: _fixture adapter initialization_. **/
	public constructor(ast_nodes: FixtureAstMapper, adapter_assembly: ProjectContextAdapterAssemblyAdapterProtocol) {
		this._python_ast_workers = new WeakMap<TestFixture, PythonAstWorkerCapabilityContract>();
		this._ast_nodes = ast_nodes;
		this._adapter_assembly = adapter_assembly;
		this._project_source = new ProjectSourceFixture(() => this.active_python_ast_worker(), this._adapter_assembly);
	}

	/** Responsibilities: _fixture lint configuration creation_. **/
	public lint_configuration(): LintRunConfiguration {
		const project_context_adapters = this._adapter_assembly.adapters();
		const adapters = project_context_adapters;
		const configuration_factory = new FixtureLintConfigurationFactory(adapters);
		return configuration_factory.create();
	}

	/** Responsibilities: _fixture file access_. **/
	public file_io(): IOContract {
		return new NodeFileIO(process.cwd());
	}

	/** Responsibilities: _shared Python worker access_. **/
	public worker(): PythonAstWorkerCapabilityContract {
		return this.active_python_ast_worker();
	}

	/** Responsibilities: _test stage timer creation_. **/
	public stage_timer(): LintStageTimer {
		return new LintStageTimer();
	}

	/** Responsibilities: _Python AST parser options_. **/
	public python_ast_options(split_batch_enabled = false): PythonAstBridgeOptions {
		const project_context_adapters = this._adapter_assembly.adapters();
		const worker = this.worker();
		const file_io = this.file_io();
		const stage_timer = this.stage_timer();
		const project_adapters = project_context_adapters;
		const crypto_adapter = project_adapters.node_crypto_adapter;
		const path_adapter = project_adapters.node_path_adapter;
		const module_url = new URL(import.meta.url);
		const module_path = module_url.pathname;
		const reporting_root = resolve(dirname(module_path), "../..");
		return {
			worker,
			analysis_identity: new ProjectAnalysisIdentity(file_io, crypto_adapter, path_adapter, reporting_root),
			default_stage_timer: stage_timer,
			split_batch_enabled,
			file_io,
			cache_enabled: process.env[NODE_ENV_VARIABLE] !== "test",
			path_adapter,
			crypto_adapter,
			unique_token_adapter: project_adapters.unique_token_adapter,
		};
	}

	/** Responsibilities: _Python AST data_. **/
	public python_ast_data(split_batch_enabled = false): PythonAstData {
		return new PythonAstData(this.python_ast_options(split_batch_enabled));
	}

	/** Responsibilities: _isolated PATH configuration_. **/
	public with_empty_path<T>(callback: CallablePathAction<T>): T {
		const path_key = "PATH";
		const original_path = process.env[path_key];
		process.env[path_key] = "";
		try {
			return callback();
		} finally {
			if (original_path === undefined) {
				process.env[path_key] = undefined;
			} else {
				process.env[path_key] = original_path;
			}
		}
	}

	/** Responsibilities: _execution lint collection fixture_. **/
	public collect_fixture_execution<Files extends { [File in keyof Files]: string }>(
		files: Files,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): ReturnType<LintRunConfiguration["lint_report"]> {
		const lint_run_factory = this.lint_configuration();
		const request = this.fixture_lint_request(files, selected_files, entry_files);
		return lint_run_factory.lint_report(request.options, request.mode);
	}

	/** Responsibilities: _in-memory lint request preparation_. **/
	public fixture_lint_request<Files extends { [File in keyof Files]: string }>(
		files: Files,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): { options: LintReportOptions; mode: LintReportMode } {
		const request_builder = new FixtureLintRequestBuilder(files, selected_files, entry_files);
		return request_builder.request();
	}

	/** Responsibilities: _production lint execution lifecycle_. **/
	public with_lint_request<T, Files extends { [File in keyof Files]: string }>(
		configuration: LintRunConfiguration,
		files: Files,
		callback: CallableLintRequest<T>,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): T {
		const request = this.fixture_lint_request(files, selected_files, entry_files);
		return callback(configuration, request.options, request.mode);
	}

	/** Responsibilities: _shared bridge lint request_. **/
	public with_shared_lint_request<T, Files extends { [File in keyof Files]: string }>(
		configuration: LintRunConfiguration,
		files: Files,
		callback: CallableLintRequest<T>,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): T {
		const request = this.fixture_lint_request(files, selected_files, entry_files);
		return callback(configuration, request.options, request.mode);
	}

	/** Responsibilities: _fixture report collection_. **/
	public collect_fixture_report<Files extends { [File in keyof Files]: string }>(
		files: Files,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): ReturnType<LintRunConfiguration["lint_report"]>["report"] {
		return this.collect_fixture_execution(files, selected_files, entry_files).report;
	}

	/** Responsibilities: _fixture violations collection_. **/
	public collect_fixture_violations<Files extends { [File in keyof Files]: string }>(
		files: Files,
		selected_files: readonly string[] = [],
		entry_files: readonly string[] = [],
	): ReturnType<LintRunConfiguration["lint_report"]>["report"]["violations"] {
		return this.collect_fixture_report(files, selected_files, entry_files).violations;
	}

	/** Responsibilities: _production fixture violations_. **/
	public collect_fixture_violations_with<Files extends { [File in keyof Files]: string }>(
		configuration: LintRunConfiguration,
		files: Files,
	): ReturnType<LintRunConfiguration["lint_report"]>["report"]["violations"] {
		return this.with_lint_request(
			configuration,
			files,
			(lint_configuration, options, mode) => lint_configuration.lint_report(options, mode).report.violations,
		);
	}

	/** Responsibilities: _fixture violation messages collection_. **/
	public violation_messages<Files extends { [File in keyof Files]: string }>(files: Files): string[] {
		const violations = this.collect_fixture_violations(files);
		const messages = violations.map((violation) => violation.message());
		return [...messages];
	}

	/** Responsibilities: _shared-parameter violations selection_. **/
	public shared_violations(
		violations: ReturnType<LintRunConfiguration["lint_report"]>["report"]["violations"],
	): ReturnType<LintRunConfiguration["lint_report"]>["report"]["violations"] {
		const shared = violations.filter((violation) => violation.message().includes("share parameter"));
		if (shared.length === 0) {
			return [];
		}
		return [...shared];
	}

	/** Responsibilities: _virtual source snapshot creation_. **/
	public fixture<Files extends { [File in keyof Files]: string }>(files: Files): Fixture {
		const root = resolve(`/virtual/${this.placement_fixture_prefix}${randomUUID()}`);
		const source_texts = new Map<string, string>();
		for (const [file, source] of Object.entries<string>(files)) {
			source_texts.set(resolve(root, file), source);
		}
		return { root, paths: [...source_texts.keys()], source_texts };
	}
}
