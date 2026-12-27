import { CLI_ENTRY, REPORTING_MODULE_URL } from "src/constants";
import { CliApplication } from "src/core/cli_application";
import type { CliProjectRunnerContract } from "src/core/cli_types";
import { PROCESS_EXIT_TERMINATION_KIND } from "src/core/constants";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import type { IOContract } from "src/io/protocols";
import { SourceText } from "src/io/source_text";
import type { NodeProcessAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePlatformRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { CliOptions, LintExitStatus } from "src/task_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptAstAdapterBundleAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _CLI invocation state_, _startup dependencies_, _exit status_. **/
export class CliEntryInvocation {
	private readonly _arguments: readonly string[];
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _platform_adapter: NodePlatformRuntimeAdapterProtocol;
	private readonly _process_adapter: NodeProcessAdapterProtocol;
	private readonly _process_launcher: PythonAstProcessLauncherContract;

	/** Responsibilities: _CLI application composition_. **/
	private create_application(
		reporting_root: string,
		process_launcher: PythonAstProcessLauncherContract,
		node_crypto_adapter: NodeCryptoTokenAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterBundleAdapterProtocol,
		file_io: IOContract,
	): CliProjectRunnerContract {
		const ast_dependencies = ast_adapters.dependencies();
		const node_runtime_adapter = new NodeRuntimeAdapter();
		return new CliApplication(file_io, new SourceText(), {
			python_process_launcher: process_launcher,
			project_context_adapters: {
				node_path_adapter: this._path_adapter,
				node_crypto_adapter,
				unique_token_adapter: node_crypto_adapter,
				typescript_ast_adapters: ast_dependencies,
				traversal_adapter: ast_adapters.traversal_adapter(),
				node_runtime_adapter,
			},
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(this._path_adapter),
			worker_url_paths: new WorkerUrlPaths(ast_dependencies.typescript),
			reporting_root,
			node_runtime_adapter,
		});
	}

	/** Responsibilities: _CLI entry path validation_. **/
	private is_cli_entry(): boolean {
		const entry_file = this._arguments[1];
		if (entry_file === undefined) {
			return false;
		}
		const source_entry = entry_file.endsWith(CLI_ENTRY);
		const bundle_file_matches = this._path_adapter.basename(entry_file) === "cli.mjs";
		const bundle_directory_matches = this._path_adapter.basename(this._path_adapter.dirname(entry_file)) === "dist";
		const npm_bin_link = this._path_adapter.basename(entry_file) === "ai-code-guard";
		const packaged_bundle = bundle_file_matches && bundle_directory_matches;
		return source_entry || packaged_bundle || npm_bin_link;
	}

	/** Responsibilities: _CLI process exit status_. **/
	private terminate_for(status: LintExitStatus): void {
		if (status.termination.kind === PROCESS_EXIT_TERMINATION_KIND) {
			this._process_adapter.terminate(status.termination.code);
		}
		if (status.lint_failed || status.review_failed) {
			this._process_adapter.terminate(1);
		}
	}

	/** Responsibilities: _CLI argument ownership_. **/
	public constructor(
		arguments_: readonly string[],
		path_adapter: NodePathAdapterProtocol,
		platform_adapter: NodePlatformRuntimeAdapterProtocol,
		process_adapter: NodeProcessAdapterProtocol,
		process_launcher: PythonAstProcessLauncherContract,
	) {
		this._arguments = arguments_;
		this._path_adapter = path_adapter;
		this._platform_adapter = platform_adapter;
		this._process_adapter = process_adapter;
		this._process_launcher = process_launcher;
	}

	/** Responsibilities: _CLI option validation_. **/
	public options(stage_timer: LintStageTimerContract): CliOptions {
		const command_line_options = new CommandLineOptions(this._arguments, this._path_adapter);
		const parsed_options = stage_timer.measure("startup", () =>
			stage_timer.measure("startup.cli-options", () => command_line_options.validated_options()),
		);
		if (!parsed_options.valid()) {
			this._process_adapter.stderr_write(parsed_options.error_message());
			this._process_adapter.terminate(2);
		}
		return parsed_options.options();
	}

	/** Responsibilities: _CLI application composition_. **/
	public application(): CliProjectRunnerContract {
		const reporting_root = this._platform_adapter.resolve_file_path(REPORTING_MODULE_URL, "..");
		const node_crypto_adapter = new NodeCryptoAdapter();
		const ast_adapters = new TypeScriptAstAdapters();
		const file_io = new NodeFileIO(this._process_adapter.working_directory());
		return this.create_application(reporting_root, this._process_launcher, node_crypto_adapter, ast_adapters, file_io);
	}

	/** Responsibilities: _CLI entry startup_, _CLI process termination_. **/
	public async run(stage_timer: LintStageTimerContract): Promise<void> {
		if (!this.is_cli_entry()) {
			return;
		}
		const options = this.options(stage_timer);
		const status = await this.application().run_project(options, stage_timer);
		this.terminate_for(status);
	}
}
