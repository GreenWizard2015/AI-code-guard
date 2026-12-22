import { spawn, spawnSync } from "node:child_process";
import { REPORTING_MODULE_URL } from "src/constants";
import { CliApplication } from "src/core/cli_application";
import type { CliProjectRunnerContract } from "src/core/cli_types";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodePythonAstProcessLauncher } from "src/core/python-ast/node_python_ast_process_launcher";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { CommandLineOptions } from "src/core/support/cli/command_line_options";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import type { IOContract } from "src/io/protocols";
import { SourceText } from "src/io/source_text";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { NodePlatformRuntimeAdapterProtocol } from "src/node_adapter_protocols";
import type { NodeCryptoTokenAdapterProtocol } from "src/node_adapter_protocols";
import type { PythonAstProcessLauncherContract } from "src/python_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { CliOptions } from "src/task_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { TypeScriptAstAdapterBundleAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _CLI invocation state_, _startup dependencies_, _exit status_. **/
export class CliEntryInvocation {
	private readonly _arguments: string[];
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _platform_adapter: NodePlatformRuntimeAdapterProtocol;

	/** Responsibilities: _CLI application composition_. **/
	private create_application(
		reporting_root: string,
		process_launcher: PythonAstProcessLauncherContract,
		node_crypto_adapter: NodeCryptoTokenAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterBundleAdapterProtocol,
		file_io: IOContract,
	): CliProjectRunnerContract {
		const ast_dependencies = ast_adapters.dependencies();
		return new CliApplication(file_io, new SourceText(), {
			python_process_launcher: process_launcher,
			project_context_adapters: {
				node_path_adapter: this._path_adapter,
				node_crypto_adapter,
				unique_token_adapter: node_crypto_adapter,
				typescript_ast_adapters: ast_dependencies,
				traversal_adapter: ast_adapters.traversal_adapter(),
			},
			ts_source_cache: new TypeScriptSourceFileCache(),
			python_import_index: new PythonImportFileIndex(this._path_adapter),
			worker_url_paths: new WorkerUrlPaths(ast_dependencies.typescript),
			reporting_root,
		});
	}

	/** Responsibilities: _CLI argument ownership_. **/
	public constructor(
		arguments_: string[],
		path_adapter: NodePathAdapterProtocol,
		platform_adapter: NodePlatformRuntimeAdapterProtocol,
	) {
		this._arguments = arguments_;
		this._path_adapter = path_adapter;
		this._platform_adapter = platform_adapter;
	}

	/** Responsibilities: _CLI option validation_. **/
	public options(stage_timer: LintStageTimerContract): CliOptions {
		const command_line_options = new CommandLineOptions(this._arguments, this._path_adapter);
		const parsed_options = stage_timer.measure("startup", () =>
			stage_timer.measure("startup.cli-options", () => command_line_options.validated_options()),
		);
		if (!parsed_options.valid()) {
			console.error(parsed_options.error_message());
			process.exit(2);
		}
		return parsed_options.options();
	}

	/** Responsibilities: _CLI application composition_. **/
	public application(): CliProjectRunnerContract {
		const reporting_root = this._platform_adapter.resolve_file_path(REPORTING_MODULE_URL, "..");
		const process_launcher = new NodePythonAstProcessLauncher(spawn, spawnSync);
		const node_crypto_adapter = new NodeCryptoAdapter();
		const ast_adapters = new TypeScriptAstAdapters();
		const file_io = new NodeFileIO(globalThis.process.cwd());
		return this.create_application(reporting_root, process_launcher, node_crypto_adapter, ast_adapters, file_io);
	}
}
