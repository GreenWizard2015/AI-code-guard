import { FoundCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	CallableCallbackValueMissing,
	CallbackExpressionValueState,
	TestCallbackAssignmentSearchState,
	TypeScriptTestCallbackAssignmentsOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _callback assignment collection_, _latest assignment selection_. **/
export class TypeScriptTestCallbackAssignments {
	private readonly _source_file: ts.SourceFile;
	private readonly _name: string;
	private readonly _declaration_position: number;
	private readonly _use_position: number;
	private readonly _starting_scope: ts.Node;
	private readonly _search_state: TestCallbackAssignmentSearchState;
	private readonly _missing_value: CallableCallbackValueMissing<CallbackExpressionValueState>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested callback scope exclusion_. **/
	private skips_nested_scope(nested_node: ts.Node, parent_scope: ts.Node, nested_binding_name: string): boolean {
		if (nested_node === parent_scope) {
			return false;
		}
		const is_function_like = this._typescript.callable_declaration.function_like(nested_node).visit(
			() => true,
			() => false,
		);
		if (is_function_like) {
			return true;
		}
		return this._typescript.statement.block(nested_node).visit(
			(block) => this.shadows_nested_binding(block, nested_binding_name),
			() => false,
		);
	}

	/** Responsibilities: _nested binding shadow detection_. **/
	private shadows_nested_binding(block: ts.Block, binding_name: string): boolean {
		return block.statements.some((statement) =>
			this._typescript.member_declaration.variable_statement(statement).visit(
				(variable_statement) =>
					variable_statement.declarationList.declarations.some((declaration) =>
						this._typescript.syntax.identifier(declaration.name).visit(
							(identifier) => identifier.text === binding_name,
							() => false,
						),
					),
				() => false,
			),
		);
	}

	/** Responsibilities: _assignment expression matching_. **/
	private assignment_value(expression_node: ts.Node, assigned_name: string): CallbackExpressionValueState {
		return this._typescript.expression_construction.binary_expression(expression_node).visit(
			(binary_expression) => {
				if (binary_expression.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
					return this._missing_value();
				}
				const assignment_matches_name = this._typescript.syntax.identifier(binary_expression.left).visit(
					(identifier) => identifier.text === assigned_name,
					() => false,
				);
				if (!assignment_matches_name) {
					return this._missing_value();
				}
				return new FoundCallbackValue<ts.Expression>(binary_expression.right);
			},
			() => this._missing_value(),
		);
	}

	/** Responsibilities: _latest assignment recording_. **/
	private record_assignment(assignment_node: ts.Node, value: ts.Expression): void {
		const position = assignment_node.getStart(this._source_file);
		const after_declaration = position > this._declaration_position;
		const before_use = position < this._use_position;
		const is_latest = position > this._search_state.latest_position;
		if (!after_declaration || !before_use) {
			return;
		}
		this._search_state.candidate_count += 1;
		if (is_latest) {
			this._search_state.latest_position = position;
			this._search_state.latest_value = new FoundCallbackValue<ts.Expression>(value);
		}
	}

	/** Responsibilities: _assignment tree traversal_. **/
	private visit(node_to_visit: ts.Node, traversal_scope: ts.Node): void {
		if (this.skips_nested_scope(node_to_visit, traversal_scope, this._name)) {
			return;
		}
		const assignment = this.assignment_value(node_to_visit, this._name);
		assignment.visit<void>(
			() => undefined,
			(value) => this.record_assignment(node_to_visit, value),
		);
		this._typescript.traversal.for_each_child(node_to_visit, (child) => this.visit(child, traversal_scope));
	}

	/** Responsibilities: _scope assignment collection_. **/
	private reset_assignments(): void {
		this._search_state.latest_position = -1;
		this._search_state.latest_value = this._missing_value();
		this._search_state.candidate_count = 0;
	}

	/** Responsibilities: _assignment collection setup_. **/
	public constructor(
		options: TypeScriptTestCallbackAssignmentsOptions,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._typescript = typescript;
		this._source_file = options.source_file;
		this._name = options.name;
		this._declaration_position = options.declaration.getStart(options.source_file);
		this._use_position = options.location.getStart(options.source_file);
		this._starting_scope = options.starting_scope;
		this._missing_value = options.missing_value;
		this._search_state = {
			latest_position: -1,
			latest_value: this._missing_value(),
			candidate_count: 0,
		};
	}

	/** Responsibilities: _scope assignment collection_. **/
	public collect_assignments(): number {
		this.reset_assignments();
		const is_block = this._typescript.statement.block(this._starting_scope).visit(
			() => true,
			() => false,
		);
		const is_source_file = this._typescript.syntax.source_file(this._starting_scope).visit(
			() => true,
			() => false,
		);
		if (!is_block && !is_source_file) {
			return 0;
		}
		this.visit(this._starting_scope, this._starting_scope);
		return this._search_state.candidate_count;
	}

	/** Responsibilities: _latest assigned callback value_. **/
	public resolve_latest_value(): CallbackExpressionValueState {
		if (this._search_state.candidate_count === 0) {
			return this._missing_value();
		}
		return this._search_state.latest_value;
	}
}
