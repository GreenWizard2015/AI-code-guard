import { TYPESCRIPT_CONFIG_FILE } from "src/constants";
import { CompilerResolutionSettings } from "src/focused/module-resolution/project-resolution/compiler_resolution_settings";
import { ProjectResolutionConfigHost } from "src/focused/module-resolution/project-resolution/project_resolution_config_host";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { ProjectConfigTextReadResult } from "src/project_config_text_read_result";
import type { ProjectSourceContentIOContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptConfigReadVisitorContract } from "src/type_script_config_adapter_protocols";
import type { TypeScriptResolutionBases } from "src/type_script_module_protocols";
import type { TypeScriptModuleResolutionOptions } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _compiler config sources_, _resolution base paths_. **/
export class ProjectResolutionConfiguration implements TypeScriptConfigReadVisitorContract<ts.ParsedCommandLine> {
	private readonly _project_root: string;
	private readonly _config_file: string;
	private readonly _source_io: ProjectSourceContentIOContract;
	private readonly _config_host: ts.ParseConfigHost;
	private readonly _configuration_sources: Set<string>;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _parsed compiler options_. **/
	private parsed_config(): ts.ParsedCommandLine {
		return this._typescript.json_configuration.config_result(
			this._config_file,
			(file) => {
				if (!this._source_io.source_available(file)) {
					return new ProjectConfigTextReadResult({ kind: "missing", text: "" });
				}
				return new ProjectConfigTextReadResult({
					kind: "found",
					text: this._source_io.source_text(file),
				});
			},
			this,
		);
	}

	/** Responsibilities: _compiler path bases_. **/
	private resolution_bases(parsed: ts.ParsedCommandLine): TypeScriptResolutionBases {
		let base_url = this._project_root;
		let paths_base = this._project_root;
		if (parsed.options.baseUrl !== undefined) {
			base_url = this._path_adapter.resolve(this._project_root, parsed.options.baseUrl);
			paths_base = base_url;
			return { base_url, paths_base };
		}
		for (const [option_name, option_value] of Object.entries(parsed.options)) {
			if (option_name === "pathsBasePath" && typeof option_value === "string") {
				paths_base = this._path_adapter.resolve(this._project_root, option_value);
				base_url = paths_base;
			}
		}
		return { base_url, paths_base };
	}

	/** Responsibilities: _configuration diagnostic source tracking_. **/
	private record_diagnostic_sources(diagnostics: readonly ts.Diagnostic[]): void {
		for (const diagnostic of diagnostics) {
			if (diagnostic.file === undefined) {
				continue;
			}
			this._configuration_sources.add(this._path_adapter.resolve(diagnostic.file.fileName));
		}
	}

	/** Responsibilities: _configuration source ownership_. **/
	public constructor(
		project_root: string,
		source_io: ProjectSourceContentIOContract,
		path_adapter: NodePathAdapterProtocol,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._project_root = project_root;
		this._path_adapter = path_adapter;
		this._config_file = path_adapter.resolve(project_root, TYPESCRIPT_CONFIG_FILE);
		this._source_io = source_io;
		this._typescript = typescript;
		this._configuration_sources = new Set<string>();
		const config_host = new ProjectResolutionConfigHost(
			this._source_io,
			this._path_adapter,
			this._configuration_sources,
		);
		this._config_host = config_host.host();
	}

	/** Responsibilities: _configuration command-line interpretation_. **/
	public parsed(config_file: ts.TsConfigSourceFile): ts.ParsedCommandLine {
		const config_path = this._path_adapter.resolve(config_file.fileName);
		this._configuration_sources.add(config_path);
		const parsed_config = this._typescript.json_configuration.parsed_command_line(
			config_file,
			this._config_host,
			this._project_root,
		);
		this.record_diagnostic_sources(parsed_config.errors);
		return parsed_config;
	}

	/** Responsibilities: _empty configuration fallback_. **/
	public failed(error: ts.Diagnostic): ts.ParsedCommandLine {
		this._configuration_sources.add(this._config_file);
		this.record_diagnostic_sources([error]);
		const empty_config = this._typescript.json_configuration.json_source_file(this._config_file, "{}");
		const parsed_config = this._typescript.json_configuration.parsed_command_line(
			empty_config,
			this._config_host,
			this._project_root,
		);
		this.record_diagnostic_sources(parsed_config.errors);
		return parsed_config;
	}

	/** Responsibilities: _transitive configuration files_. **/
	public configuration_files(): readonly string[] {
		this._configuration_sources.add(this._config_file);
		this.parsed_config();
		return [...this._configuration_sources];
	}

	/** Responsibilities: _compiler module options_. **/
	public module_options(resolution_mode: string): TypeScriptModuleResolutionOptions {
		const parsed = this.parsed_config();
		const bases = this.resolution_bases(parsed);
		const settings = new CompilerResolutionSettings(parsed.options, bases.paths_base);
		return {
			base_url: bases.base_url,
			paths_base: bases.paths_base,
			package_conditions: settings.package_conditions(resolution_mode),
			paths: settings.path_mappings(),
		};
	}
}
