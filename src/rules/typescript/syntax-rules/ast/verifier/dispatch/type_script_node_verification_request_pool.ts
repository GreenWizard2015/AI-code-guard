import type { RuleContextContract } from "src/linting/types";
import type {
	MutableTypeScriptNodeVerificationRequest,
	TypeScriptNodeVerificationRequestPoolContract,
	TypeScriptNodeVerificationRequestSlotContract,
} from "src/ast_verifier_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _nested verification request reuse_, _scoped request state_. **/
export class TypeScriptNodeVerificationRequestPool
	implements TypeScriptNodeVerificationRequestPoolContract, TypeScriptNodeVerificationRequestSlotContract
{
	private readonly _request: MutableTypeScriptNodeVerificationRequest;
	private readonly _nested_pools: TypeScriptNodeVerificationRequestSlotContract[];
	private readonly _active_depths: number[];

	/** Responsibilities: _verification request state update_. **/
	private update_request(next_node: ts.Node, next_context: RuleContextContract): void {
		if (this._request.node === next_node && this._request.context === next_context) {
			return;
		}
		this._request.node = next_node;
		this._request.context = next_context;
	}

	/** Responsibilities: _request pool initialization_. **/
	public constructor(node: ts.Node, context: RuleContextContract) {
		this._request = { node, context };
		this._nested_pools = [];
		this._active_depths = [];
	}

	/** Responsibilities: _nested node request acquisition_. **/
	public begin(subject: ts.Node, rule_context: RuleContextContract): TypeScriptNodeVerificationRequest {
		const depth = this._active_depths.length;
		if (depth === 0) {
			this.update_request(subject, rule_context);
			this._active_depths.push(depth);
			return this._request;
		}
		const nested_depth = depth - 1;
		let nested_pool = this._nested_pools[nested_depth];
		if (nested_pool === undefined) {
			nested_pool = new TypeScriptNodeVerificationRequestPool(subject, rule_context);
			this._nested_pools.push(nested_pool);
		}
		this._active_depths.push(nested_depth);
		return nested_pool.activate(subject, rule_context);
	}

	/** Responsibilities: _active request depth tracking_. **/
	public finish(): void {
		this._active_depths.pop();
	}

	/** Responsibilities: _nested request activation_. **/
	public activate(nested_node: ts.Node, nested_context: RuleContextContract): TypeScriptNodeVerificationRequest {
		this.update_request(nested_node, nested_context);
		return this._request;
	}
}
