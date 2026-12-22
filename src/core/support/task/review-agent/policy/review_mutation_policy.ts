import type {
	ReviewDeletionPolicyContract,
	ReviewMutationPolicyContract,
	ReviewPathPolicyContract,
	ReviewWriteRequest,
} from "src/core/support/task/review-agent/protocols";
import type { HookDecision } from "src/model_types";

/** Responsibilities: _review path validation_, _review status policy_. **/
export class ReviewMutationPolicy implements ReviewMutationPolicyContract {
	private readonly _paths: ReviewPathPolicyContract;
	private readonly _deletion_policy: ReviewDeletionPolicyContract;

	/** Responsibilities: _policy initialization_. **/
	public constructor(paths: ReviewPathPolicyContract, deletion_policy: ReviewDeletionPolicyContract) {
		this._paths = paths;
		this._deletion_policy = deletion_policy;
	}

	/** Responsibilities: _review-file mutations_. **/
	public write_decision(request: ReviewWriteRequest): HookDecision {
		let path = request.file_path;
		if (path.length === 0) {
			path = request.fallback_path;
		}
		if (!this._paths.allows_file(path)) {
			return { allowed: false, reason: "Review writes must stay in .ai-code-guard/review/." };
		}
		if (this._deletion_policy.file(path, request.cwd).allows_write()) {
			return { allowed: true, reason: "" };
		}
		return { allowed: false, reason: "Only open review findings may be changed." };
	}

}
