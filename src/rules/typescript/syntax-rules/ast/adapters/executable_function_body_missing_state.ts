import type {
	CallableFoundExecutableFunctionBody,
	CallableMissingExecutableFunctionBody,
	ExecutableFunctionBodyStateContract,
} from "src/type_script_ast_executable_body_protocols";
import type ts from "typescript";

/** Responsibilities: _missing executable body state_, _candidate node access_. **/
export class ExecutableFunctionBodyMissingState implements ExecutableFunctionBodyStateContract {
	private readonly _candidate: ts.Node;

	/** Responsibilities: _missing body candidate initialization_. **/
	public constructor(candidate: ts.Node) {
		this._candidate = candidate;
	}

	/** Responsibilities: _body availability status_. **/
	public present(): boolean {
		return false;
	}

	/** Responsibilities: _function candidate access_. **/
	public candidate_node(): ts.Node {
		return this._candidate;
	}

	/** Responsibilities: _body identity rejection_. **/
	public matches_body(candidate: ts.ConciseBody): boolean {
		void candidate;
		return false;
	}

	/** Responsibilities: _missing body visitor dispatch_. **/
	public evaluate<T>(
		missing: CallableMissingExecutableFunctionBody<T>,
		found: CallableFoundExecutableFunctionBody<T>,
	): T {
		void found;
		return missing();
	}
}
