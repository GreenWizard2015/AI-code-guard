import type {
	TypeScriptConfigTextReadResultContract,
	TypeScriptConfigTextReadVisitorContract,
} from "src/type_script_config_adapter_protocols";

/** Responsibilities: _configuration fixture state_, _configuration visitor dispatch_. **/
export class ConfigurationTextReadResultFixture implements TypeScriptConfigTextReadResultContract {
	private readonly _found: boolean;
	private readonly _text: string;

	/** Responsibilities: _configuration test result initialization_. **/
	public constructor(found: boolean, text: string) {
		this._found = found;
		this._text = text;
	}

	/** Responsibilities: _configuration test result dispatch_. **/
	public visit<Result>(visitor: TypeScriptConfigTextReadVisitorContract<Result>): Result {
		if (this._found) {
			return visitor.found(this._text);
		}
		return visitor.missing();
	}
}
