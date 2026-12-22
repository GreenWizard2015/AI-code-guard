import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { PYTHON_PROJECT_CONFIGURATION_FILE } from "src/constants";
import type { PytestSettings } from "src/linting/types";
import type { NormalizedAstSource } from "src/types";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";

/** Responsibilities: _test path matching_, _test declaration lookup_. **/
export class PytestTestDiscovery {
	private readonly _project_root: string;
	private readonly _source_io: ProjectSourceIOContract;
	private readonly _settings_cache: Map<string, PytestSettings>;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _pytest value parsing_. **/
	private pytest_values(configuration: string, key: string): string[] {
		const expression = new RegExp(`^\\s*${key}\\s*=\\s*(.*?)\\s*$`, "mu");
		const match = configuration.match(expression);
		if (match === null) {
			return [];
		}
		const value = match[1];
		if (value === undefined) {
			return [];
		}
		return value
			.replace(/^\[/u, "")
			.replace(/\]$/u, "")
			.split(/[\s,]+/u)
			.map((item) => item.replace(/^['"]|['"]$/gu, ""))
			.filter((item) => item.length > 0);
	}

	/** Responsibilities: _pytest glob matching_. **/
	private pattern_matches(patterns: readonly string[], value: string): boolean {
		for (const pattern of patterns) {
			const escaped_parts = pattern.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
			const expression = escaped_parts.join(".*");
			const matcher = new RegExp(`^${expression}$`, "u");
			if (matcher.test(value)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _pytest project configuration loading_. **/
	private pytest_configuration(project_root: string, source_io: ProjectSourceIOContract): string {
		const candidates = [
			this._path_adapter.join(project_root, "pytest.ini"),
			this._path_adapter.join(project_root, PYTHON_PROJECT_CONFIGURATION_FILE),
		];
		for (const path of candidates) {
			if (!source_io.source_available(path)) {
				continue;
			}
			const configuration = source_io.source_text(path);
			if (!path.endsWith(PYTHON_PROJECT_CONFIGURATION_FILE)) {
				return configuration;
			}
			return this.pyproject_pytest_section(configuration);
		}
		return "";
	}

	/** Responsibilities: _pytest TOML section extraction_. **/
	private pyproject_pytest_section(configuration: string): string {
		const lines = configuration.split("\n");
		const section_start = this.pytest_section_start(lines);
		if (section_start < 0) {
			return "";
		}
		const section_end = this.next_toml_section(lines, section_start);
		return lines.slice(section_start + 1, section_end).join("\n");
	}

	/** Responsibilities: _pytest section location_. **/
	private pytest_section_start(lines: readonly string[]): number {
		for (let index = 0; index < lines.length; index += 1) {
			const line = lines[index];
			if (line !== undefined && /^\s*\[tool\.pytest\.ini_options\]\s*$/u.test(line)) {
				return index;
			}
		}
		return -1;
	}

	/** Responsibilities: _next TOML section boundary_. **/
	private next_toml_section(lines: readonly string[], section_start: number): number {
		for (let index = section_start + 1; index < lines.length; index += 1) {
			const line = lines[index];
			if (line !== undefined && /^\s*\[/u.test(line)) {
				return index;
			}
		}
		return lines.length;
	}

	/** Responsibilities: _pytest pattern defaults_. **/
	private patterns_or_default(configured: readonly string[], fallback: string): readonly string[] {
		if (configured.length === 0) {
			return [fallback];
		}
		return configured;
	}

	/** Responsibilities: _pytest settings_. **/
	private read_settings(project_root: string, source_io: ProjectSourceIOContract): PytestSettings {
		const configuration = this.pytest_configuration(project_root, source_io);
		const configured_python_files = this.pytest_values(configuration, "python_files");
		const configured_python_classes = this.pytest_values(configuration, "python_classes");
		return {
			testpaths: this.pytest_values(configuration, "testpaths"),
			python_files: this.patterns_or_default(configured_python_files, "test_*.py"),
			python_classes: this.patterns_or_default(configured_python_classes, "Test*"),
		};
	}

	/** Responsibilities: _pytest settings loading_. **/
	private settings(): PytestSettings {
		const cached = this._settings_cache.get(this._project_root);
		if (cached !== undefined) {
			return cached;
		}
		const settings = this.read_settings(this._project_root, this._source_io);
		this._settings_cache.set(this._project_root, settings);
		return settings;
	}

	/** Responsibilities: _pytest test declaration lookup_. **/
	private has_test_method(source: NormalizedAstSource, python_classes: readonly string[]): boolean {
		for (const class_node of source.classes) {
			if (!this.pattern_matches(python_classes, class_node.identity.name)) {
				continue;
			}
			for (const method of class_node.structure.methods) {
				if (method.identity.name.startsWith("test_")) {
					return true;
				}
			}
		}
		for (const function_node of source.functions) {
			if (function_node.identity.name.startsWith("test_")) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _pytest discovery dependencies_. **/
	public constructor(
		project_root: string,
		source_io: ProjectSourceIOContract,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._project_root = project_root;
		this._source_io = source_io;
		this._settings_cache = new Map<string, PytestSettings>();
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _pytest testpath membership_. **/
	public testpath_matches(relative_path: string): boolean {
		const settings = this.settings();
		const source_path = relative_path.replaceAll("\\", "/");
		for (const path of settings.testpaths) {
			const normalized = path.replaceAll("\\", "/").replace(/\/$/u, "");
			if (normalized.length === 0 || source_path === normalized) {
				return true;
			}
			if (source_path.startsWith(`${normalized}/`)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _pytest module collection_. **/
	public test_module_matches(source: LintSourceRecordData): boolean {
		const settings = this.settings();
		const separator = source.relative_path.lastIndexOf("/");
		const file_name = source.relative_path.slice(separator + 1);
		if (!this.pattern_matches(settings.python_files, file_name)) {
			return false;
		}
		return this.has_test_method(source.normalized_ast.source, settings.python_classes);
	}
}
