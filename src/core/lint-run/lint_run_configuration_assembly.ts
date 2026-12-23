import { TextFileDiscovery } from "src/core/discovery/text_file_discovery";
import { LintRunAnalysis } from "src/core/lint-analysis/lint_run_analysis";
import { LintInputFileSelector } from "src/core/lint-run/lint_input_file_selector";
import { LintRunWorkerLifecycle } from "src/core/lint-run/lint_run_worker_lifecycle";
import type {
	LintRunConfigurationAssemblyContract,
	LintRunConfigurationAssemblyOptions,
	LintRunConfigurationAssemblyResult,
} from "src/core/lint-run/types";
import type {
	LintRunAnalysisServices,
	LintRunCryptoAdapterContract,
	LintRunInputFileServices,
} from "src/core/lint-run/types";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { UnusedCode } from "src/core/project-source/unused_code";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstWorkerRegistry } from "src/core/python-ast/python_ast_worker_registry";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { ProjectAnalysisIdentity } from "src/project_analysis_identity";
import type {
	LintRunAnalysisContract,
	LintRunWorkerLifecycleContract,
	ProjectAnalysisIdentityContract,
} from "src/runtime_protocols";

/** Responsibilities: _lint analysis services_, _worker lifecycle composition_. **/
export class LintRunConfigurationAssembly implements LintRunConfigurationAssemblyContract {
	private readonly _options: LintRunConfigurationAssemblyOptions;

	/** Responsibilities: _input-file service composition_. **/
	private input_file_services(): LintRunInputFileServices {
		const operating_system = new NodePlatformAdapter();
		const text_files = new TextFileDiscovery(this._options.source_io, this._options.path_adapter, operating_system);
		const input_file_selector = new LintInputFileSelector(
			text_files,
			this._options.source_io,
			this._options.path_adapter,
			operating_system,
		);
		return { text_files, input_file_selector };
	}

	/** Responsibilities: _lint analysis execution_. **/
	private lint_run_analysis(
		input_services: LintRunInputFileServices,
		analysis_identity: ProjectAnalysisIdentityContract,
		crypto_adapter: LintRunCryptoAdapterContract,
	): LintRunAnalysisContract {
		return new LintRunAnalysis({
			text_files: input_services.text_files,
			analysis_identity,
			path_adapter: this._options.path_adapter,
			unique_token_adapter: crypto_adapter,
			typescript_ast_adapters: this._options.typescript_ast_adapters,
			file_io: this._options.file_io,
			source_io: this._options.source_io,
			unused_code: new UnusedCode(this._options.python_import_index, this._options.worker_url_paths),
			registry_constructor: this._options.registry_constructor,
			python_import_index: this._options.python_import_index,
		});
	}

	/** Responsibilities: _worker lifecycle composition_. **/
	private worker_lifecycle(services: LintRunAnalysisServices): LintRunWorkerLifecycleContract {
		const bridge = new PythonAstBridge({
			process_launcher: this._options.process_launcher,
			reporting_root: this._options.reporting_root,
			path_adapter: this._options.path_adapter,
			crypto_adapter: services.crypto_adapter,
			unique_token_adapter: services.crypto_adapter,
		});
		const registry = new PythonAstWorkerRegistry(process, this._options.process_launcher, services.crypto_adapter);
		const worker_lifecycle = new LintRunWorkerLifecycle({
			registry,
			worker_arguments: bridge.worker_arguments(),
			worker_options: bridge.worker_options(),
			analysis_identity: services.analysis_identity,
			path_adapter: this._options.path_adapter,
			crypto_adapter: services.crypto_adapter,
			unique_token_adapter: services.crypto_adapter,
			file_io: this._options.file_io,
			cache_enabled: bridge._cache_enabled,
		});
		worker_lifecycle.start_session();
		return worker_lifecycle;
	}

	/** Responsibilities: _analysis services composition_. **/
	private analysis_services(
		input_services: LintRunInputFileServices,
		analysis_identity: ProjectAnalysisIdentityContract,
		crypto_adapter: LintRunCryptoAdapterContract,
	): LintRunAnalysisServices {
		return {
			dependencies: {
				input_file_selector: input_services.input_file_selector,
				lint_run_analysis: this.lint_run_analysis(input_services, analysis_identity, crypto_adapter),
				analysis_identity,
				file_io: this._options.file_io,
				source_io: this._options.source_io,
			},
			analysis_identity,
			crypto_adapter,
		};
	}

	/** Responsibilities: _project IO dependencies_. **/
	public constructor(options: LintRunConfigurationAssemblyOptions) {
		this._options = options;
	}

	/** Responsibilities: _lint service dependency composition_. **/
	public assemble(): LintRunConfigurationAssemblyResult {
		const input_services = this.input_file_services();
		const crypto_adapter = new NodeCryptoAdapter();
		const analysis_identity = new ProjectAnalysisIdentity(
			this._options.file_io,
			crypto_adapter,
			this._options.path_adapter,
			this._options.reporting_root,
		);
		const analysis_services = this.analysis_services(input_services, analysis_identity, crypto_adapter);
		return {
			dependencies: analysis_services.dependencies,
			worker_lifecycle: this.worker_lifecycle(analysis_services),
		};
	}
}
