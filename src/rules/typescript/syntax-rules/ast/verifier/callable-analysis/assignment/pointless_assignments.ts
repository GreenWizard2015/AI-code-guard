import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { TYPE_SCRIPT_CALLABLE_BODY_KINDS } from "src/constants";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { TypeScriptCallableBody } from "src/parser/typescript-aliases/callables/type_script_callable_body";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { Assignment } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptAssignmentAnalysisContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _pointless assignment detection_, _callable node verification_. **/
export class PointlessAssignments implements ASTSourceRuleContract {
	private readonly _assignment_analysis: TypeScriptAssignmentAnalysisContract;
	private readonly _callable_body: TypeScriptCallableBody;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _assignment source node resolution_. **/
	private assignment_node(candidate: Assignment): ts.Node {
		let node: ts.Node = candidate.initializer;
		while (this.has_var_parent(node)) {
			node = node.parent;
		}
		const parent = node.parent;
		if (parent !== undefined) {
			return this._typescript.member_declaration.variable_statement(parent).visit(
				(statement) => statement,
				() => node,
			);
		}
		return node;
	}

	/** Responsibilities: _assignment ancestor boundary_. **/
	private has_var_parent(node: ts.Node): boolean {
		const parent = node.parent;
		if (parent === undefined) {
			return false;
		}
		return !this._typescript.member_declaration.variable_statement(parent).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _return-linked assignment reporting_. **/
	private append_returned_assignment(
		statement: ts.ReturnStatement,
		candidates: Assignment[],
		context: RuleContextContract,
	): void {
		const returned_names = this._assignment_analysis.returned_names_from(statement);
		for (const returned_name of returned_names) {
			if (candidates.length === 0) {
				continue;
			}
			if (!this._assignment_analysis.pointless_assignment(candidates, returned_name)) {
				continue;
			}
			const first_candidate = candidates.at(0);
			if (first_candidate === undefined) {
				continue;
			}
			context.for_node(this.assignment_node(first_candidate)).append_rule(RULE_IDS.pointless_assignment);
		}
	}

	/** Responsibilities: _callable body assignment scan_. **/
	private scan_callable_assignments(body: ts.Block, context: RuleContextContract): void {
		let candidates: Assignment[] = [];
		for (const statement of body.statements) {
			const assignments = this._assignment_analysis.assignment_value(statement, context.state().source.source_file);
			if (assignments.length > 0) {
				const assignment = assignments.at(0);
				if (assignment !== undefined) {
					candidates.push(assignment);
				}
				continue;
			}
			this._typescript.statement.return_statement(statement).visit(
				(return_statement) => this.append_returned_assignment(return_statement, candidates, context),
				() => undefined,
			);
			candidates = [];
		}
	}

	/** Responsibilities: _pointless assignment verifier initialization_. **/
	public constructor(
		assignment_analysis: TypeScriptAssignmentAnalysisContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._assignment_analysis = assignment_analysis;
		this._typescript = typescript;
		this._callable_body = new TypeScriptCallableBody(TYPE_SCRIPT_CALLABLE_BODY_KINDS, typescript);
	}

	/** Responsibilities: _pointless assignment source activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _pointless assignment AST dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._callable_body.resolve(request.node, false, (body) => {
			return this._typescript.statement.block(body).visit(
				(block) => {
					this.scan_callable_assignments(block, request.context);
					return true;
				},
				() => false,
			);
		});
	}
}
