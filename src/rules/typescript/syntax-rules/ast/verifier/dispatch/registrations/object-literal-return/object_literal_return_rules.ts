import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { ObjectLiteralReturnAnalysisContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	ObjectReturnNodes,
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _object literal return checks_, _source alias analysis_. **/
export class ObjectLiteralReturnRules implements ASTSourceRuleContract {
	private readonly _nodes_by_context: WeakMap<RuleContextContract, ObjectReturnNodes>;
	private readonly _analysis: ObjectLiteralReturnAnalysisContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object return node collection_. **/
	private append_return_node(node: ts.Node, context: RuleContextContract): void {
		const alias = this._typescript.module_analysis.type_alias_declaration(node).visit(
			(type_alias) => type_alias,
			() => undefined,
		);
		const return_statement = this._typescript.statement.return_statement(node).visit(
			(statement) => statement,
			() => undefined,
		);
		if (alias === undefined && return_statement === undefined) { return; }
		let nodes = this._nodes_by_context.get(context);
		if (nodes === undefined) {
			nodes = { aliases: [], returns: [] };
			this._nodes_by_context.set(context, nodes);
		}
		if (alias !== undefined) { nodes.aliases.push(alias); }
		if (return_statement !== undefined) { nodes.returns.push(return_statement); }
	}

	/** Responsibilities: _object return caching_. **/
	public constructor(analysis: ObjectLiteralReturnAnalysisContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._nodes_by_context = new WeakMap();
		this._analysis = analysis;
		this._typescript = typescript;
	}

	/** Responsibilities: _object return rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.includes("return");
	}

	/** Responsibilities: _object return node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this.append_return_node(request.node, request.context);
	}

	/** Responsibilities: _object return source analysis_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		const nodes = this._nodes_by_context.get(context);
		this._nodes_by_context.delete(context);
		if (nodes === undefined || nodes.returns.length === 0) {
			return;
		}
		context
			.state()
			.analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_object_literal_return}`, () =>
				this._analysis.append_violations(context, nodes),
			);
	}
}
