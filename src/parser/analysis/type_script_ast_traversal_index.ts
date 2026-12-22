import { TypeScriptAstTraversalIndexState } from "src/parser/analysis/type_script_ast_traversal_index_state";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	CallableTypeScriptAstTraversalDecision,
	CallableTypeScriptAstTraversalVisitor,
	TypeScriptAstTraversalNode,
	TypeScriptDeclarationLists,
} from "src/typescript_runtime_types";
import ts from "typescript";

/** Responsibilities: _AST preorder cache_, _subtree range index_. **/
export class TypeScriptAstTraversalIndex {
	private readonly _state: TypeScriptAstTraversalIndexState;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _children: ts.Node[];
	private readonly _pending_contexts: TypeScriptAstTraversalNode[];
	private readonly _pending_depths: number[];
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _inherited traversal context_. **/
	private child_context(node: ts.Node, inherited: TypeScriptAstTraversalNode): TypeScriptAstTraversalNode {
		if (node.kind === ts.SyntaxKind.ClassDeclaration || node.kind === ts.SyntaxKind.ClassExpression) {
			return this._typescript.declaration_structure.class_like(node).visit(
				(class_node) => {
				let owner = "";
				if (class_node.name !== undefined) {
					owner = class_node.name.text;
				}
				return { ...inherited, owner };
				},
				() => inherited,
			);
		}
		if (!this._function_like_kinds.has(node.kind)) {
			return inherited;
		}
		const inside_constructor = inherited.inside_constructor || node.kind === ts.SyntaxKind.Constructor;
		return { ...inherited, inside_constructor, function_owner: node };
	}

	/** Responsibilities: _child traversal scheduling_. **/
	private append_children(current: TypeScriptAstTraversalNode, parent_depth: number): void {
		this._children.length = 0;
		current.node.forEachChild((child) => {
			this._children.push(child);
		});
		const inherited = this.child_context(current.node, current);
		for (let index = this._children.length - 1; index >= 0; index -= 1) {
			const child = this._children[index];
			if (child === undefined) {
				continue;
			}
			this._pending_contexts.push({
				node: child,
				inside_constructor: inherited.inside_constructor,
				owner: inherited.owner,
				function_owner: inherited.function_owner,
			});
			this._pending_depths.push(parent_depth + 1);
		}
	}

	/** Responsibilities: _next pending node collection_. **/
	private collect_next_node(): void {
		const context = this._pending_contexts.pop();
		const depth = this._pending_depths.pop();
		if (context === undefined || depth === undefined) {
			return;
		}
		this._state.append_node(context, depth);
		this.append_children(context, depth);
	}

	/** Responsibilities: _cached subtree traversal_. **/
	private visit_cached_range(
		root_index: number,
		range_end: number,
		visit_decision: CallableTypeScriptAstTraversalDecision,
	): void {
		let index = root_index;
		while (index <= range_end) {
			const traversal_node = this._state._nodes[index];
			if (traversal_node === undefined) {
				index += 1;
				continue;
			}
			if (visit_decision(traversal_node)) {
				index += 1;
				continue;
			}
			index = (this._state._subtree_ends[index] ?? index) + 1;
		}
	}

	/** Responsibilities: _traversal index initialization_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._state = new TypeScriptAstTraversalIndexState(source_file, typescript);
		this._typescript = typescript;
		this._children = [];
		this._pending_contexts = [];
		this._pending_depths = [];
		this._function_like_kinds = new Set([
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
	}

	/** Responsibilities: _AST preorder collection_. **/
	public collect(): void {
		if (this._state._nodes.length > 0) {
			return;
		}
		this._pending_contexts.push({
			node: this._state._source_file,
			inside_constructor: false,
			owner: "",
			function_owner: this._state._source_file,
		});
		this._pending_depths.push(0);
		while (this._pending_contexts.length > 0) {
			this.collect_next_node();
		}
		this._state.close_ranges(0, this._state._nodes.length - 1);
	}

	/** Responsibilities: _cached traversal node sequence_. **/
	public nodes(): readonly TypeScriptAstTraversalNode[] {
		return this._state._nodes;
	}

	/** Responsibilities: _cached ordered declaration projections_. **/
	public declaration_lists(): TypeScriptDeclarationLists {
		this.collect();
		return this._state._declaration_lists;
	}

	/** Responsibilities: _cached subtree traversal_. **/
	public visit_cached_nodes(
		root_node: ts.Node,
		should_descend: CallableTypeScriptAstTraversalDecision,
	): boolean {
		const root_index = this._state._node_indices.get(root_node);
		if (root_index === undefined) {
			return false;
		}
		const range_end = this._state._subtree_ends[root_index] ?? root_index;
		this.visit_cached_range(root_index, range_end, should_descend);
		return true;
	}

	/** Responsibilities: _cached registered-node dispatch_. **/
	public visit_registered_nodes(
		root_node: ts.Node,
		registered_node_kinds: ArrayLike<number>,
		visitor: CallableTypeScriptAstTraversalVisitor,
	): boolean {
		const root_index = this._state._node_indices.get(root_node);
		if (root_index === undefined) {
			return false;
		}
		const range_end = this._state._subtree_ends[root_index] ?? root_index;
		for (let index = root_index; index <= range_end; index += 1) {
			const traversal_node = this._state._nodes[index];
			if (traversal_node !== undefined && registered_node_kinds[traversal_node.node.kind] === 1) {
				visitor(traversal_node);
			}
		}
		return true;
	}
}
