import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptConditionalParentIndexContract,
	TypeScriptExpressionContainersContract,
} from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _conditional parent lookup_, _conditional statement classification_. **/
export class TypeScriptConditionalParentIndex implements TypeScriptConditionalParentIndexContract {
	private readonly _expression_containers: TypeScriptExpressionContainersContract;
	private readonly _parent_results: WeakMap<ts.BinaryExpression, boolean>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _conditional parent traversal_. **/
	private find_parent(search_node: ts.Node, path: ts.BinaryExpression[]): boolean {
		const container = search_node.parent;
		if (container === undefined) {
			return false;
		}
		this._typescript.expression_construction.binary_expression(search_node).visit(
			(binary) => path.push(binary),
			() => undefined,
		);
		if (!this._expression_containers.contains(container, search_node)) {
			return this.statement_condition_parent(container, search_node);
		}
		const cached_result = this._typescript.expression_construction.binary_expression(container).visit(
			(binary) => this._parent_results.get(binary),
			() => undefined,
		);
		if (cached_result !== undefined) {
			return cached_result;
		}
		return this.find_parent(container, path);
	}

	/** Responsibilities: _simple statement condition matching_. **/
	private simple_condition_parent(candidate_statement: ts.Node, candidate_condition: ts.Node): boolean {
		const matches = [
			this._typescript.expression_shape.expression_statement(candidate_statement).visit(
				(statement) => statement.expression === candidate_condition,
				() => false,
			),
			this._typescript.statement.if_statement(candidate_statement).visit(
				(statement) => statement.expression === candidate_condition,
				() => false,
			),
			this._typescript.statement.while_statement(candidate_statement).visit(
				(statement) => statement.expression === candidate_condition,
				() => false,
			),
			this._typescript.statement.post_condition_loop(candidate_statement).visit(
				(statement) => statement.expression === candidate_condition,
				() => false,
			),
		];
		return matches.some((matches_condition) => matches_condition);
	}

	/** Responsibilities: _compound statement condition matching_. **/
	private compound_condition_parent(parent_statement: ts.Node, parent_condition: ts.Node): boolean {
		const matches = [
			this._typescript.statement.for_statement(parent_statement).visit(
				(statement) => statement.condition === parent_condition,
				() => false,
			),
			this._typescript.statement.return_statement(parent_statement).visit(
				(statement) => statement.expression === parent_condition,
				() => false,
			),
			this._typescript.statement.switch_statement(parent_statement).visit(
				(statement) => statement.expression === parent_condition,
				() => false,
			),
			this._typescript.expression_construction.conditional_expression(parent_statement).visit(
				(expression) => expression.condition === parent_condition,
				() => false,
			),
		];
		return matches.some((matches_condition) => matches_condition);
	}

	/** Responsibilities: _conditional parent index initialization_. **/
	public constructor(
		expression_containers: TypeScriptExpressionContainersContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_containers = expression_containers;
		this._parent_results = new WeakMap<ts.BinaryExpression, boolean>();
		this._typescript = typescript;
	}

	/** Responsibilities: _conditional parent classification_. **/
	public conditional_parent(binary_expression: ts.BinaryExpression): boolean {
		const cached = this._parent_results.get(binary_expression);
		if (cached !== undefined) {
			return cached;
		}
		const path: ts.BinaryExpression[] = [];
		const result = this.find_parent(binary_expression, path);
		for (const expression of path) {
			this._parent_results.set(expression, result);
		}
		return result;
	}

	/** Responsibilities: _statement condition parent classification_. **/
	public statement_condition_parent(statement_node: ts.Node, condition_node: ts.Node): boolean {
		if (this.simple_condition_parent(statement_node, condition_node)) {
			return true;
		}
		return this.compound_condition_parent(statement_node, condition_node);
	}
}
