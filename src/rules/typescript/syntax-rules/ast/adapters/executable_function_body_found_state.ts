import type {
	CallableFoundExecutableFunctionBody,
	CallableMissingExecutableFunctionBody,
	ExecutableFunctionBodyStateAdapterProtocol,
} from "src/type_script_ast_executable_body_protocols";
import type ts from "typescript";

/** Responsibilities: _executable body state_, _function declaration access_. **/
export class ExecutableFunctionBodyFoundState implements ExecutableFunctionBodyStateAdapterProtocol {
	private readonly _declaration: ts.FunctionLikeDeclaration;
	private readonly _body: ts.ConciseBody;

	/** Responsibilities: _function body state initialization_. **/
	public constructor(declaration: ts.FunctionLikeDeclaration, body: ts.ConciseBody) {
		this._declaration = declaration;
		this._body = body;
	}

	/** Responsibilities: _body availability status_. **/
	public present(): boolean {
		return true;
	}

	/** Responsibilities: _function declaration access_. **/
	public candidate_node(): ts.Node {
		return this._declaration;
	}

	/** Responsibilities: _executable body identity comparison_. **/
	public matches_body(candidate: ts.ConciseBody): boolean {
		return candidate === this._body;
	}

	/** Responsibilities: _body visitor dispatch_. **/
	public evaluate<T>(_: CallableMissingExecutableFunctionBody<T>, found: CallableFoundExecutableFunctionBody<T>): T {
		return found(this._declaration, this._body);
	}
}
