import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalNode, TypeScriptDeclarationLists } from "src/typescript_runtime_types";
import ts from "typescript";

/** Responsibilities: _AST traversal storage_, _declaration projections_. **/
export class TypeScriptAstTraversalIndexState {
	public readonly _source_file: ts.SourceFile;
	public readonly _nodes: TypeScriptAstTraversalNode[];
	public readonly _subtree_ends: number[];
	public readonly _node_indices: WeakMap<ts.Node, number>;
	public readonly _open_ranges: number[];
	public readonly _type_aliases: ts.TypeAliasDeclaration[];
	public readonly _class_interface_nodes: ts.Node[];
	public readonly _shape_nodes: ts.Node[];
	public readonly _declaration_lists: TypeScriptDeclarationLists;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _declaration node indexing_. **/
	private append_alias_node(node: ts.Node): boolean {
		if (node.kind !== ts.SyntaxKind.TypeAliasDeclaration) {
			return false;
		}
		return this._typescript.member_declaration.type_alias_declaration(node).visit(
			(type_alias) => {
				this._type_aliases.push(type_alias);
				this._shape_nodes.push(type_alias);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _declaration node indexing_. **/
	private append_declaration_node(node: ts.Node): void {
		if (this.append_alias_node(node)) {
			return;
		}
		if (node.kind === ts.SyntaxKind.InterfaceDeclaration) {
			this._class_interface_nodes.push(node);
			this._shape_nodes.push(node);
			return;
		}
		if (node.kind === ts.SyntaxKind.ClassDeclaration || node.kind === ts.SyntaxKind.ClassExpression) {
			this._class_interface_nodes.push(node);
		}
	}

	/** Responsibilities: _AST traversal state initialization_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._typescript = typescript;
		this._nodes = [];
		this._subtree_ends = [];
		this._node_indices = new WeakMap<ts.Node, number>();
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

	/** Responsibilities: _subtree range completion_. **/
	public close_ranges(range_depth: number, final_index: number): void {
		while (this._open_ranges.length > range_depth) {
			const closed_index = this._open_ranges.pop();
			if (closed_index !== undefined) {
				this._subtree_ends[closed_index] = final_index;
			}
		}
	}

	/** Responsibilities: _node range indexing_. **/
	public append_node(traversal_node: TypeScriptAstTraversalNode, node_depth: number): void {
		const index = this._nodes.length;
		this.close_ranges(node_depth, index - 1);
		this._nodes.push(traversal_node);
		this.append_declaration_node(traversal_node.node);
		this._node_indices.set(traversal_node.node, index);
		this._subtree_ends.push(index);
		this._open_ranges.push(index);
	}
}
