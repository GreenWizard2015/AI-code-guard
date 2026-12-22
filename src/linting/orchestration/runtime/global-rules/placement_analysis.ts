import {
	DOCUMENTATION_FUNCTIONS_MODULE_NAME,
	MIN_PER_DIRECTORY,
	MODULE_CONSTANT_KIND,
	MODULE_INTERFACE_KIND,
	MODULE_PROTOCOL_KIND,
	MODULE_TYPE_KIND,
	PLACEMENT_DIAGNOSTIC_GUIDANCE,
} from "src/constants";
import { PlacementPath } from "src/linting/orchestration/runtime/global-rules/placement_path";
import type { PlacementAnalysisOptions } from "src/linting/orchestration/runtime/global-rules/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { RuleParameters } from "src/rule_parameters";
import { MODULE_FUNCTION_KIND, MODULE_PROTOCOL_NAME } from "src/rules/constants";
import type { PlacementAnalysisContract } from "src/shared_services_protocols";
import type { RuleParametersContract } from "src/type_script_reference_protocols";
import { RuleParameterName } from "src/types";

/** Responsibilities: _placement candidate analysis_, _destination path suggestions_. **/
export class PlacementAnalysis implements PlacementAnalysisContract {
	private readonly _target_path: string;
	private readonly _importers: string[];
	private readonly _root: string;
	private readonly _placement_path: PlacementPath;
	private readonly _directory_source_counts: ReadonlyMap<string, number>;
	private readonly _boundary: string;
	private readonly _target_parts: string[];
	private readonly _importer_parts: string[][];
	private readonly _common_parts: string[];
	private readonly _common: string;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _suggested module locations_. **/
	private suggested_locations(): string {
		const file_name = this._path_adapter.basename(this._target_path);
		const stem = file_name.slice(0, -this._path_adapter.extname(file_name).length);
		let common_file = `${this._common}/${file_name}`;
		if (!this._common) {
			common_file = file_name;
		}
		const caller_folders = new Set(this._importer_parts.flat());
		let folder = stem;
		if (caller_folders.has(stem)) {
			folder = "focused";
		}
		let focused_file = `${this._common}/${folder}/${file_name}`;
		if (!this._common) {
			focused_file = `${folder}/${file_name}`;
		}
		return `${common_file} or ${focused_file}`;
	}

	/** Responsibilities: _package placement path_. **/
	private package_prefix(): string {
		if (!this._boundary) {
			return "";
		}
		return this._path_adapter.relative(this._root, this._boundary).replaceAll("\\", "/");
	}

	/** Responsibilities: _package-qualified placement path_. **/
	private qualify_package_path(path: string): string {
		const prefix = this.package_prefix();
		if (!prefix) {
			return path;
		}
		return `${prefix}/${path}`;
	}

	/** Responsibilities: _construction importer names_. **/
	private importer_names(): string {
		return this._importers
			.map((file) => this._path_adapter.relative(this._root, file))
			.sort()
			.join(", ");
	}

	/** Responsibilities: _focused folder placement candidate_. **/
	private has_distinct_folder(): boolean {
		if (this._target_parts.length <= this._common_parts.length) {
			return false;
		}
		return this._placement_path.focused_folder_distinct(this._target_parts, this._common_parts, this._importer_parts);
	}

	/** Responsibilities: _grouped module classification_. **/
	private grouped_module(): boolean {
		const shared_parts = this._placement_path.common_parts([this._target_parts, ...this._importer_parts]);
		const grouping_depth = this._target_parts.length - shared_parts.length;
		if (grouping_depth < 1 || grouping_depth > 2) {
			return false;
		}
		const source_count = this._directory_source_counts.get(this._path_adapter.dirname(this._target_path));
		if (source_count === undefined) {
			return false;
		}
		return source_count >= MIN_PER_DIRECTORY;
	}

	/** Responsibilities: _target placement acceptance_. **/
	private has_acceptable_placement(): boolean {
		if (this.grouped_module() || this.has_distinct_folder()) {
			return false;
		}
		if (this._importers.length === 1) {
			const importer_parts = this._importer_parts.at(0);
			if (importer_parts === undefined) {
				return false;
			}
			return this._target_parts.join("/") !== importer_parts.join("/");
		}
		return this._target_parts.length - this._common_parts.length >= 2;
	}

	/** Responsibilities: _member destination lookup_. **/
	private member_file_name(kind: string): string {
		if (kind === MODULE_CONSTANT_KIND) {
			return `${MODULE_CONSTANT_KIND}s`;
		}
		if (kind === MODULE_TYPE_KIND || kind === MODULE_INTERFACE_KIND || kind === MODULE_PROTOCOL_KIND) {
			if (kind === MODULE_PROTOCOL_KIND) {
				return MODULE_PROTOCOL_NAME;
			}
			return "types";
		}
		if (kind === MODULE_FUNCTION_KIND) {
			return DOCUMENTATION_FUNCTIONS_MODULE_NAME;
		}
		return "";
	}

	/** Responsibilities: _placement analysis initialization_. **/
	public constructor(options: PlacementAnalysisOptions) {
		if (typeof options !== "object" || options === null) {
			throw new TypeError("PlacementAnalysis requires an options object");
		}
		this._root = options.root;
		this._directory_source_counts = options.directory_source_counts;
		this._target_path = options.target;
		this._importers = options.importers;
		this._path_adapter = options.path_adapter;
		this._placement_path = new PlacementPath(options.root, options.files, options.path_adapter);
		this._boundary = this._placement_path.python_package_root(options.target);
		this._target_parts = this._placement_path.boundary_path_parts(this._boundary, options.target);
		this._importer_parts = options.importers.map((file) =>
			this._placement_path.boundary_path_parts(this._boundary, file),
		);
		this._common_parts = this._placement_path.common_parts(this._importer_parts);
		this._common = this._common_parts.join("/");
	}

	/** Responsibilities: _placement target path_. **/
	public target(): string {
		return this._target_path;
	}

	/** Responsibilities: _placement acceptance_. **/
	public valid(): boolean {
		if (this._boundary && this._target_parts.length === 0) {
			return false;
		}
		return this.has_acceptable_placement();
	}

	/** Responsibilities: _member destination lookup_. **/
	public member_location(kind: string): string {
		const extension = this._path_adapter.extname(this._target_path);
		if (kind === MODULE_FUNCTION_KIND) {
			return `${DOCUMENTATION_FUNCTIONS_MODULE_NAME}${extension}`;
		}
		let prefix = "";
		if (this._common.length > 0) {
			prefix = `${this._common}/`;
		}
		const member_file = this.member_file_name(kind);
		if (member_file.length > 0) {
			return this.qualify_package_path(`${prefix}${member_file}${extension}`);
		}
		return this.qualify_package_path(this.suggested_locations());
	}

	/** Responsibilities: _placement diagnostic parameters_. **/
	public parameters(members: string): RuleParametersContract {
		return new RuleParameters(
			new Map<RuleParameterName, string>([
				[RuleParameterName.Target, this._path_adapter.relative(this._root, this._target_path)],
				[RuleParameterName.Importers, this.importer_names()],
				[RuleParameterName.Members, members],
				[RuleParameterName.PlacementMessage, "module is placed deeper than its import boundary"],
				[RuleParameterName.Suggestions, this.qualify_package_path(this.suggested_locations())],
				[RuleParameterName.Guidance, PLACEMENT_DIAGNOSTIC_GUIDANCE],
			]),
		);
	}
}
