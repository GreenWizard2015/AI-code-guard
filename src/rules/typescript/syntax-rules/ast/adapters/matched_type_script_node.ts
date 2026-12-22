import type {
	CallableMatchedNodeMapper,
	CallableUnmatchedNodeMapper,
	TypeScriptNodeMatchContract,
	TypeScriptNodeMatchVisitorContract,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _matched node state_, _node identity matching_. **/
export class MatchedTypeScriptNode<T extends ts.Node> implements TypeScriptNodeMatchContract<T> {
	private readonly _node: T;

	/** Responsibilities: _matched node initialization_. **/
	public constructor(node: T) {
		this._node = node;
	}

	/** Responsibilities: _matched state identification_. **/
	public matched(): boolean {
		return true;
	}

	/** Responsibilities: _matched candidate access_. **/
	public candidate_node(): ts.Node {
		return this._node;
	}

	/** Responsibilities: _matched node visitor dispatch_. **/
	public visit<Result>(visitor: TypeScriptNodeMatchVisitorContract<T, Result>): Result {
		return visitor.matched(this._node);
	}

	/** Responsibilities: _matched node result mapping_. **/
	public map<Result>(matched: CallableMatchedNodeMapper<T, Result>, unmatched: CallableUnmatchedNodeMapper<Result>): Result {
		void unmatched;
		return matched(this._node);
	}
}
