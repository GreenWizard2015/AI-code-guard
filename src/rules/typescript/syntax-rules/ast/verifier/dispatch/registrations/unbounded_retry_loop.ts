import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { CallableNodePredicate } from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _attempt ownership_, _loop continuation policy_. **/
export class UnboundedRetryLoop implements ASTSourceRuleContract {
	private readonly _retry_results: WeakMap<ts.WhileStatement, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested loop boundary detection_. **/
	private nested_boundary(current: ts.Node, root: ts.Node): boolean {
		if (current === root) {
			return false;
		}
		if (
			this._typescript.callable_declaration.function_like(current).visit(
				() => true,
				() => false,
			)
		) {
			return true;
		}
		return this._typescript.statement.iteration_statement(current, false).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _nested operation lookup_. **/
	private contains_node(search_root: ts.Node, predicate: CallableNodePredicate): boolean {
		let found = false;
		const visit = (current: ts.Node): void => {
			if (found || this.nested_boundary(current, search_root)) {
				return;
			}
			if (predicate(current)) {
				found = true;
				return;
			}
			this._typescript.traversal.for_each_child(current, visit);
		};
		visit(search_root);
		return found;
	}

	/** Responsibilities: _unbounded attempt detection_. **/
	private has_unbounded_retry(node: ts.WhileStatement): boolean {
		const cached = this._retry_results.get(node);
		if (cached !== undefined) {
			return cached;
		}
		const found = this.contains_node(node, (current) => {
			const try_statement = this._typescript.statement.try_statement(current).visit(
				(statement) => statement,
				() => undefined,
			);
			return try_statement !== undefined && this.try_contains_continue(try_statement);
		});
		this._retry_results.set(node, found);
		return found;
	}

	/** Responsibilities: _catch continuation pattern_. **/
	private try_contains_continue(node: ts.TryStatement): boolean {
		const catch_clause = node.catchClause;
		if (catch_clause === undefined) {
			return false;
		}
		const has_attempt = this.contains_node(node.tryBlock, (current) =>
			this._typescript.expression_construction.call_expression(current).visit(
				() => true,
				() => false,
			),
		);
		if (!has_attempt) {
			return false;
		}
		return this.contains_node(catch_clause.block, (current) =>
			this._typescript.statement.continue_statement(current).visit(
				() => true,
				() => false,
			),
		);
	}

	/** Responsibilities: _loop attempt cache_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._retry_results = new WeakMap<ts.WhileStatement, boolean>();
		this._typescript = typescript;
	}

	/** Responsibilities: _source prefilter_. **/
	public active_for(source_code: string): boolean {
		return source_code.includes("while");
	}

	/** Responsibilities: _attempt owner policy_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.statement.while_statement(request.node).visit(
			(while_statement) => {
				if (while_statement.expression.kind !== ts.SyntaxKind.TrueKeyword) {
					return;
				}
				if (!this.has_unbounded_retry(while_statement)) {
					return;
				}
				request.context.for_node(while_statement).append_rule(RULE_IDS.retry_without_ownership);
			},
			() => undefined,
		);
	}
}
