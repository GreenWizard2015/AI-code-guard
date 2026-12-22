import { TypeScriptCallExpressionInspector } from "src/model/type_script_call_expression_inspector";
import type { TypeScriptCallReferenceCollectorContract } from "src/model/protocols";
import type { TypeScriptAstOptions } from "src/model/types";
import { TypeScriptAstDispatchPhase } from "src/parser/analysis/protocols";
import { TypeScriptReferenceOwnership } from "src/parser/references/identity/references/type_script_reference_ownership";
import { TypeScriptCallReferenceCollection } from "src/model/ast/declarations/call-references/type_script_call_reference_collection";
import { TypeScriptCallReferenceNestedTraversal } from "src/model/ast/declarations/call-references/type_script_call_reference_nested_traversal";
import type { TypeScriptCallExpressionInspectorContract } from "src/typescript_analysis_protocols";
import type { AstCallableReferenceRecord } from "src/source_types";
import type { AstCallableReference } from "src/types";
import type { TypeScriptAstNodeObserverRegistryContract } from "src/parser/analysis/protocols";
import type { TypeScriptAstTraversalContract } from "src/typescript_runtime_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _reference traversal setup_, _reference snapshot ownership_. **/
export class TypeScriptCallReferenceCollector implements TypeScriptCallReferenceCollectorContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _traversal: TypeScriptAstTraversalContract;
	private readonly _node_dispatcher: TypeScriptAstNodeObserverRegistryContract<void>;
	private readonly _expression_inspector: TypeScriptCallExpressionInspectorContract;
	private readonly _collected_references: AstCallableReferenceRecord[];
	private readonly _reference_collection: TypeScriptCallReferenceCollection;
	private readonly _nested_traversal: TypeScriptCallReferenceNestedTraversal;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _direct reference node classification_. **/
	private direct_reference_node(node: ts.Node): boolean {
		switch (node.kind) {
			case ts.SyntaxKind.PropertyAssignment:
			case ts.SyntaxKind.VariableDeclaration:
			case ts.SyntaxKind.Parameter:
			case ts.SyntaxKind.ReturnStatement:
			case ts.SyntaxKind.BinaryExpression:
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _nested call reference traversal_. **/
	private append_nested_reference(visited_node: ts.Node, traversal_owner: string): void {
		if (this._expression_shape.is_call_expression(visited_node)) {
			this._nested_traversal.append_nested_values(visited_node, traversal_owner);
			this._nested_traversal.append_call_target(visited_node, traversal_owner);
			return;
		}
		if (this._expression_shape.is_new_expression(visited_node)) {
			this._nested_traversal.append_new_node(visited_node, traversal_owner);
			return;
		}
		if (this._expression_shape.is_array_literal(visited_node)) {
			this._nested_traversal.append_nested_values(visited_node, traversal_owner);
		}
	}

	/** Responsibilities: _callable reference collector initialization_. **/
	public constructor(options: TypeScriptAstOptions) {
		const source = options.source;
		const dispatch = options.dispatch;
		const declarations = options.declarations;
		const aliases = options.aliases;
		this._expression_inspector = new TypeScriptCallExpressionInspector({
			declaration_index: declarations.declaration_index,
			stored_bind_aliases: aliases.stored_bind_aliases,
			static_expression_values: aliases.static_expression_values,
			expression_aliases: aliases.expression_aliases,
			expression_names: aliases.expression_names,
			ast_adapters: options.ast_adapters,
		});
		const reference_ownership = new TypeScriptReferenceOwnership(options);
		this._source_file = source.source_file;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._traversal = source.traversal;
		this._node_dispatcher = dispatch.node_dispatcher;
		this._collected_references = [];
		this._reference_collection = new TypeScriptCallReferenceCollection(
			this._source_file,
			reference_ownership,
			this._collected_references,
			options.ast_adapters,
		);
		this._nested_traversal = new TypeScriptCallReferenceNestedTraversal(
			this._expression_inspector,
			this._reference_collection,
			options.ast_adapters,
		);
		const reference_node_kinds: ts.SyntaxKind[] = [
			ts.SyntaxKind.PropertyAssignment,
			ts.SyntaxKind.VariableDeclaration,
			ts.SyntaxKind.Parameter,
			ts.SyntaxKind.ReturnStatement,
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.NewExpression,
			ts.SyntaxKind.ArrayLiteralExpression,
		];
		this._node_dispatcher.register(
			TypeScriptAstDispatchPhase.ReferenceState,
			reference_node_kinds,
			({ node, owner }) => this.append_reference(node, owner),
		);
	}

	/** Responsibilities: _callable reference aggregation_. **/
	public append_reference(visited_node: ts.Node, traversal_owner = ""): void {
		if (!this.direct_reference_node(visited_node)) {
			this.append_nested_reference(visited_node, traversal_owner);
			return;
		}
		const expressions = this._expression_inspector.direct_value_expression(visited_node);
		this._reference_collection.append_direct_reference(expressions, traversal_owner);
	}

	/** Responsibilities: _callable reference snapshot_. **/
	public collect(): AstCallableReference[] {
		this._collected_references.length = 0;
		this._node_dispatcher.dispatch(
			TypeScriptAstDispatchPhase.ReferenceState,
			this._traversal,
			this._source_file,
			undefined,
		);
		return [...this._collected_references];
	}

	/** Responsibilities: _callable reference snapshot_. **/
	public references(): AstCallableReference[] {
		return [...this._collected_references];
	}
}
