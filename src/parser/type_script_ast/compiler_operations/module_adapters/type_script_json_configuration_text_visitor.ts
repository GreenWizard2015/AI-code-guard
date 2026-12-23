import { ProjectConfigTextReadResult } from "src/project_config_text_read_result";
import type { TypeScriptConfigTextReadVisitorContract } from "src/type_script_config_adapter_protocols";
import type { CallableConfigurationTextCapture } from "src/type_script_config_adapter_protocols";
import type { ProjectConfigTextReadResultAdapterProtocol } from "src/types";

/** Responsibilities: _configuration text adaptation_, _source text ownership_. **/
export class TypeScriptJsonConfigurationTextVisitor
	implements TypeScriptConfigTextReadVisitorContract<ProjectConfigTextReadResultAdapterProtocol>
{
	private readonly _file_name: string;
	private readonly _path: string;
	private readonly _capture_source_text: CallableConfigurationTextCapture;

	/** Responsibilities: _configuration source ownership_. **/
	public constructor(file_name: string, path: string, capture_source_text: CallableConfigurationTextCapture) {
		this._file_name = file_name;
		this._path = path;
		this._capture_source_text = capture_source_text;
	}

	/** Responsibilities: _source path ownership_, _text state adaptation_. **/
	public found(text: string): ProjectConfigTextReadResultAdapterProtocol {
		if (this._path === this._file_name) {
			this._capture_source_text(text);
		}
		return new ProjectConfigTextReadResult({ kind: "found", text });
	}

	/** Responsibilities: _missing text adaptation_. **/
	public missing(): ProjectConfigTextReadResultAdapterProtocol {
		return new ProjectConfigTextReadResult({ kind: "missing", text: "" });
	}
}
