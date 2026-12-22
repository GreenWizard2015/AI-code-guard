import type {
	CallableMatchedNodeMapper,
	CallableUnmatchedNodeMapper,
	TypeScriptNodeMatchContract,
	TypeScriptNodeMatchVisitorContract,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _unmatched node state_, _node identity rejection_. **/
export class UnmatchedTypeScriptNode<T extends ts.Node> implements TypeScriptNodeMatchContract<T> {
	private readonly _candidate: ts.Node;

	/** Responsibilities: _unmatched candidate retention_. **/
	public constructor(candidate: ts.Node) {
		this._candidate = candidate;
	}

	/** Responsibilities: _unmatched state identification_. **/
	public matched(): boolean {
		return false;
	}

	/** Responsibilities: _unmatched candidate access_. **/
	public candidate_node(): ts.Node {
		return this._candidate;
	}

	/** Responsibilities: _unmatched node visitor dispatch_. **/
	public visit<Result>(visitor: TypeScriptNodeMatchVisitorContract<T, Result>): Result {
		return visitor.unmatched();
	}

	/** Responsibilities: _unmatched result mapping_. **/
	public map<Result>(matched: CallableMatchedNodeMapper<T, Result>, unmatched: CallableUnmatchedNodeMapper<Result>): Result {
		void matched;
		return unmatched();
	}
}
