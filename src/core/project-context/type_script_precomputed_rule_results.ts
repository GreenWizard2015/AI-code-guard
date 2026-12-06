import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type {
	TypeScriptPrecomputedRuleResultsContract,
	TypeScriptRuleNodeLookupRequest,
	TypeScriptRuleResultApplication,
	TypeScriptRuleResultCaptureRequest,
	TypeScriptRuleResultIndex,
	TypeScriptRuleResultReplayRequest,
} from "src/typescript_analysis_protocols";

/** Responsibilities: _rule result storage_, _diagnostic replay_. **/
export class TypeScriptPrecomputedRuleResults implements TypeScriptPrecomputedRuleResultsContract {
	private readonly _mode: TypeScriptPrecomputedRuleResultsMode;
	private readonly _results: TypeScriptRuleResultIndex;

	/** Responsibilities: _diagnostic recording_. **/
	private capture_rule(request: TypeScriptRuleResultApplication): boolean {
		const start = request.violations.length;
		try {
			request.operation();
		} catch (error) {
			request.violations.splice(start);
			throw error;
		}
		const captured = request.violations.splice(start);
		this.capture({ rule: request.rule, node: request.node, violations: captured });
		return true;
	}

	/** Responsibilities: _cached diagnostic replay_. **/
	private replay_rule(request: TypeScriptRuleResultReplayRequest): boolean {
		if (!this.contains(request.lookup)) {
			return false;
		}
		request.violations.push(...this.violations(request.lookup));
		return true;
	}

	/** Responsibilities: _rule result storage initialization_. **/
	public constructor(mode: TypeScriptPrecomputedRuleResultsMode, results: TypeScriptRuleResultIndex) {
		this._mode = mode;
		this._results = results;
	}

	/** Responsibilities: _precomputed result availability_. **/
	public precomputed(): boolean {
		return this._mode !== TypeScriptPrecomputedRuleResultsMode.Unavailable;
	}

	/** Responsibilities: _rule diagnostic recording_. **/
	public capture(request: TypeScriptRuleResultCaptureRequest): void {
		if (this._mode !== TypeScriptPrecomputedRuleResultsMode.Capture) {
			throw new Error("Rule results can only be recorded in capture mode.");
		}
		let by_node = this._results.get(request.rule);
		if (by_node === undefined) {
			by_node = new WeakMap();
			this._results.set(request.rule, by_node);
		}
		by_node.set(request.node, request.violations);
	}

	/** Responsibilities: _rule result availability_. **/
	public contains(request: TypeScriptRuleNodeLookupRequest): boolean {
		if (this._mode !== TypeScriptPrecomputedRuleResultsMode.Replay) {
			return false;
		}
		const by_node = this._results.get(request.rule);
		if (by_node === undefined) {
			return false;
		}
		return by_node.has(request.node);
	}

	/** Responsibilities: _per-node diagnostic retrieval_. **/
	public violations(request: TypeScriptRuleNodeLookupRequest): readonly ViolationContract[] {
		if (this._mode !== TypeScriptPrecomputedRuleResultsMode.Replay) {
			return [];
		}
		const by_node = this._results.get(request.rule);
		if (by_node === undefined) {
			return [];
		}
		const result = by_node.get(request.node);
		if (result === undefined) {
			return [];
		}
		return result;
	}

	/** Responsibilities: _cached diagnostic application_. **/
	public apply(request: TypeScriptRuleResultApplication): boolean {
		if (this._mode === TypeScriptPrecomputedRuleResultsMode.Unavailable) {
			return false;
		}
		if (this._mode === TypeScriptPrecomputedRuleResultsMode.Capture) {
			return this.capture_rule(request);
		}
		return this.replay_rule({
			violations: request.violations,
			lookup: { rule: request.rule, node: request.node },
		});
	}

	/** Responsibilities: _replay cache snapshot_. **/
	public replay_cache(): TypeScriptPrecomputedRuleResultsContract {
		if (this._mode === TypeScriptPrecomputedRuleResultsMode.Unavailable) {
			throw new Error("Unavailable rule results cannot be replayed.");
		}
		return new TypeScriptPrecomputedRuleResults(TypeScriptPrecomputedRuleResultsMode.Replay, this._results);
	}
}
