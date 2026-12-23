import type { TypeScriptConfigTextReadVisitorContract } from "src/type_script_config_adapter_protocols";
import type { ProjectConfigTextReadResultAdapterProtocol, ProjectConfigTextState } from "src/types";

/** Responsibilities: _configuration text state queries_, _configuration visitor dispatch_. **/
export class ProjectConfigTextReadResult implements ProjectConfigTextReadResultAdapterProtocol {
	private readonly _state: ProjectConfigTextState;

	/** Responsibilities: _configuration text state ownership_. **/
	public constructor(state: ProjectConfigTextState) {
		this._state = state;
	}

	/** Responsibilities: _configuration text availability_. **/
	public text_present(): boolean {
		return this._state.kind === "found";
	}

	/** Responsibilities: _configuration text value_. **/
	public text(): string {
		return this._state.text;
	}

	/** Responsibilities: _configuration text visitor dispatch_. **/
	public visit<Result>(visitor: TypeScriptConfigTextReadVisitorContract<Result>): Result {
		if (this.text_present()) {
			return visitor.found(this.text());
		}
		return visitor.missing();
	}
}
