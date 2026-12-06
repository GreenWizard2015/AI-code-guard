import type {
	CallableTypeScriptAstTraversalDecision,
	TypeScriptAstTraversalNode,
	TypeScriptDeclarationLists,
} from "src/typescript_runtime_types";
import ts from "typescript";

/** Responsibilities: _AST preorder cache_, _subtree range index_. **/
export class TypeScriptAstTraversalIndex {
	private readonly _source_file: ts.SourceFile;
	private readonly _node_list: TypeScriptAstTraversalNode[];
	private readonly _subtree_end_indices: number[];
	private readonly _node_indices: WeakMap<ts.Node, number>;
	private readonly _children: ts.Node[];
	private readonly _open_ranges: number[];
	private readonly _type_aliases: ts.TypeAliasDeclaration[];
	private readonly _class_interface_nodes: ts.Node[];
	private readonly _shape_nodes: ts.Node[];
	private readonly _declaration_lists: TypeScriptDeclarationLists;

	/** Responsibilities: _declaration projection collection_. **/
	private append_declaration_node(node: ts.Node): void {
		if (ts.isTypeAliasDeclaration(node)) {
			this._type_aliases.push(node);
			this._shape_nodes.push(node);
			return;
		}
		if (ts.isInterfaceDeclaration(node)) {
			this._class_interface_nodes.push(node);
			this._shape_nodes.push(node);
			return;
		}
		if (ts.isClassLike(node)) {
			this._class_interface_nodes.push(node);
		}
	}

	/** Responsibilities: _next cached node index_. **/
	private next_cached_index(index: number, visit_descendants: boolean): number {
		if (visit_descendants) {
			return index + 1;
		}
		return (this._subtree_end_indices[index] ?? index) + 1;
	}

	/** Responsibilities: _cached preorder range visitation_. **/
	private visit_cached_range(
		root_index: number,
		range_end: number,
		should_descend: CallableTypeScriptAstTraversalDecision,
	): void {
		let index = root_index;
		while (index <= range_end) {
			const traversal_node = this._node_list[index];
			if (traversal_node === undefined) {
				index += 1;
				continue;
			}
			index = this.next_cached_index(index, should_descend(traversal_node));
		}
	}

	/** Responsibilities: _inherited node context_. **/
	private child_context(node: ts.Node, inherited: TypeScriptAstTraversalNode): TypeScriptAstTraversalNode {
		if (ts.isClassLike(node)) {
			let owner = "";
			if (node.name !== undefined) {
				owner = node.name.text;
			}
			return { ...inherited, owner };
		}
		if (ts.isFunctionLike(node)) {
			let inside_constructor = inherited.inside_constructor;
			if (ts.isConstructorDeclaration(node)) {
				inside_constructor = true;
			}
			return { ...inherited, inside_constructor, function_owner: node };
		}
		return inherited;
	}

	/** Responsibilities: _preorder child frames_. **/
	private append_children(
		current: TypeScriptAstTraversalNode,
		depth: number,
		pending_nodes: ts.Node[],
		pending_contexts: TypeScriptAstTraversalNode[],
		pending_depths: number[],
	): void {
		this._children.length = 0;
		current.node.forEachChild((child) => {
			this._children.push(child);
		});
		const inherited = this.child_context(current.node, current);
		for (let index = this._children.length - 1; index >= 0; index -= 1) {
			const child = this._children[index];
			if (child !== undefined) {
				pending_nodes.push(child);
				pending_contexts.push({
					node: child,
					inside_constructor: inherited.inside_constructor,
					owner: inherited.owner,
					function_owner: inherited.function_owner,
				});
				pending_depths.push(depth + 1);
			}
		}
	}

	/** Responsibilities: _subtree range closure_. **/
	private close_ranges(ancestor_depth: number, final_index: number): void {
		while (this._open_ranges.length > ancestor_depth) {
			const closed_index = this._open_ranges.pop();
			if (closed_index !== undefined) {
				this._subtree_end_indices[closed_index] = final_index;
			}
		}
	}

	/** Responsibilities: _preorder node frame_. **/
	private append_collected_node(traversal_node: TypeScriptAstTraversalNode, depth: number): void {
		const index = this._node_list.length;
		this.close_ranges(depth, index - 1);
		this._node_list.push(traversal_node);
		this.append_declaration_node(traversal_node.node);
		this._node_indices.set(traversal_node.node, index);
		this._subtree_end_indices.push(index);
		this._open_ranges.push(index);
	}

	/** Responsibilities: _pending preorder traversal_. **/
	private collect_pending_nodes(): void {
		const pending_nodes: ts.Node[] = [this._source_file];
		const pending_contexts: TypeScriptAstTraversalNode[] = [
			{
				node: this._source_file,
				inside_constructor: false,
				owner: "",
				function_owner: this._source_file,
			},
		];
		const pending_depths: number[] = [0];
		while (pending_nodes.length > 0) {
			this.collect_next_node(pending_nodes, pending_contexts, pending_depths);
		}
		this.close_ranges(0, this._node_list.length - 1);
	}

	/** Responsibilities: _one pending preorder node_. **/
	private collect_next_node(
		pending_nodes: ts.Node[],
		pending_contexts: TypeScriptAstTraversalNode[],
		pending_depths: number[],
	): void {
		const current_node = pending_nodes.pop();
		const current = pending_contexts.pop();
		const depth = pending_depths.pop();
		if (current_node === undefined || current === undefined || depth === undefined) {
			return;
		}
		this.append_collected_node(current, depth);
		this.append_children(current, depth, pending_nodes, pending_contexts, pending_depths);
	}

	/** Responsibilities: _traversal index dependencies_. **/
	public constructor(source_file: ts.SourceFile) {
		this._source_file = source_file;
		this._node_list = [];
		this._subtree_end_indices = [];
		this._node_indices = new WeakMap();
		this._children = [];
		this._open_ranges = [];
		this._type_aliases = [];
		this._class_interface_nodes = [];
		this._shape_nodes = [];
		this._declaration_lists = {
			type_aliases: this._type_aliases,
			class_interface_nodes: this._class_interface_nodes,
			shape_nodes: this._shape_nodes,
		};
	}

	/** Responsibilities: _cached AST preorder_. **/
	public collect(): void {
		if (this._node_list.length > 0) {
			return;
		}
		this.collect_pending_nodes();
	}

	/** Responsibilities: _cached traversal node sequence_. **/
	public nodes(): readonly TypeScriptAstTraversalNode[] {
		return this._node_list;
	}

	/** Responsibilities: _cached ordered declaration projections_. **/
	public declaration_lists(): TypeScriptDeclarationLists {
		this.collect();
		return this._declaration_lists;
	}

	/** Responsibilities: _cached subtree traversal_. **/
	public visit_cached_nodes(root_node: ts.Node, should_descend: CallableTypeScriptAstTraversalDecision): boolean {
		const root_index = this._node_indices.get(root_node);
		if (root_index === undefined) {
			return false;
		}
		const range_end = this._subtree_end_indices[root_index] ?? root_index;
		this.visit_cached_range(root_index, range_end, should_descend);
		return true;
	}
}
