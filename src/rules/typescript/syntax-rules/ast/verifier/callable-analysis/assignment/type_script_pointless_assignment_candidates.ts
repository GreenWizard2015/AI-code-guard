import type { Assignment } from "src/model_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _single assignment return detection_, _assignment-chain return detection_. **/
export class TypeScriptPointlessAssignmentCandidates {
	private readonly _candidates: Assignment[];
	private readonly _returned_name: string;
	private readonly _function_initializer_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _initializer logical-operation check_. **/
	private is_logical_expression(node: ts.Node): boolean {
		return this._typescript.expression_construction.binary_expression(node).visit(
			(expression) =>
				expression.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken ||
				expression.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
				expression.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken,
			() => false,
		);
	}

	/** Responsibilities: _initializer identifier collection_. **/
	private identifier_names(node: ts.Node): Set<string> {
		const names = new Set<string>();
		const visit = (child: ts.Node): void => {
			this._typescript.syntax.identifier(child).visit(
				(identifier) => names.add(identifier.text),
				() => undefined,
			);
			this._typescript.traversal.for_each_child(child, visit);
		};
		visit(node);
		return names;
	}

	/** Responsibilities: _final assignment eligibility_. **/
	private rejects_last_assignment(last: Assignment): boolean {
		if (last.name !== this._returned_name) {
			return true;
		}
		if (last.destructured) {
			return true;
		}
		return this._function_initializer_kinds.has(last.initializer.kind);
	}

	/** Responsibilities: _assignment reuse verification_. **/
	private reuses_prior_assignments(last: Assignment): boolean {
		if (this._candidates.slice(1).every((candidate) => candidate.simple_alias)) {
			return true;
		}
		const names = this.identifier_names(last.initializer);
		return this._candidates.slice(0, -1).every((candidate) => names.has(candidate.name));
	}

	/** Responsibilities: _candidate-state initialization_. **/
	public constructor(
		candidates: Assignment[],
		returned_name: string,
		function_initializer_kinds: ReadonlySet<ts.SyntaxKind>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._candidates = candidates;
		this._returned_name = returned_name;
		this._function_initializer_kinds = function_initializer_kinds;
		this._typescript = typescript;
	}

	/** Responsibilities: _single assignment state check_. **/
	/** Responsibilities: _single assignment return match_. **/
	public pointless_single_assignment(): boolean {
		if (this._candidates.length !== 1) {
			return false;
		}
		for (const candidate of this._candidates) {
			return candidate.name === this._returned_name && !this.is_logical_expression(candidate.initializer);
		}
		return false;
	}

	/** Responsibilities: _assignment chain return match_. **/
	public pointless_assignment_chain(): boolean {
		if (this._candidates.length <= 1) {
			return false;
		}
		const last = this._candidates.at(-1);
		if (last === undefined || this.rejects_last_assignment(last)) {
			return false;
		}
		return this.reuses_prior_assignments(last);
	}
}
