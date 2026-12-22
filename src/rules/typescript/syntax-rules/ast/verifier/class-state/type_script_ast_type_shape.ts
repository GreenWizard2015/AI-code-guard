import { COLLECTION_TYPE_NAMES } from "src/constants";
import { READONLY_BUILTIN_TYPES, TYPESCRIPT_ARRAY_TYPE_NAME } from "src/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _AST type classification_, _collection type classification_. **/
export class TypeScriptAstTypeShape {
	private readonly _type: ts.TypeNode;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _primitive type classification_. **/
	private primitive_type(node: ts.TypeNode): boolean {
		const primitive_kinds = [
			ts.SyntaxKind.StringKeyword,
			ts.SyntaxKind.NumberKeyword,
			ts.SyntaxKind.BooleanKeyword,
			ts.SyntaxKind.BigIntKeyword,
			ts.SyntaxKind.SymbolKeyword,
			ts.SyntaxKind.NullKeyword,
		];
		if (primitive_kinds.includes(node.kind)) {
			return true;
		}
		return this._type_nodes.is_literal_type(node);
	}

	/** Responsibilities: _collection reference classification_. **/
	private collection_type_reference(type_reference: ts.TypeReferenceNode): boolean {
		if (!this._expressions.is_identifier(type_reference.typeName)) {
			return false;
		}
		const name = type_reference.typeName.text;
		if (name === TYPESCRIPT_ARRAY_TYPE_NAME) {
			return true;
		}
		if (COLLECTION_TYPE_NAMES.has(name)) {
			return true;
		}
		return READONLY_BUILTIN_TYPES.has(name);
	}

	/** Responsibilities: _named primitive reference classification_. **/
	private builtin_data_reference(type_reference: ts.TypeReferenceNode): boolean {
		if (!this._expressions.is_identifier(type_reference.typeName)) {
			return false;
		}
		return ["Boolean", "Number", "String"].includes(type_reference.typeName.text);
	}

	/** Responsibilities: _composite type expansion_. **/
	private expand_composite(node: ts.TypeNode, pending: ts.TypeNode[]): boolean {
		if (this._type_nodes.is_union_type(node)) {
			pending.push(...node.types);
			return true;
		}
		if (this._type_nodes.is_parenthesized_type(node)) {
			pending.push(node.type);
			return true;
		}
		return false;
	}

	/** Responsibilities: _data type member classification_. **/
	private data_member(type_node: ts.TypeNode): boolean {
		if (this.primitive_type(type_node)) {
			return true;
		}
		if (this._type_nodes.is_array_type(type_node) || type_node.kind === ts.SyntaxKind.TupleType) {
			return true;
		}
		if (!this._type_nodes.is_type_reference(type_node)) {
			return false;
		}
		return this.collection_type_reference(type_node) || this.builtin_data_reference(type_node);
	}

	/** Responsibilities: _scalar type member classification_. **/
	private scalar_member(scalar_node: ts.TypeNode): boolean {
		if (this.primitive_type(scalar_node)) {
			return true;
		}
		return this._type_nodes.is_type_reference(scalar_node) && this.builtin_data_reference(scalar_node);
	}

	/** Responsibilities: _type shape initialization_. **/
	public constructor(
		type: ts.TypeNode,
		type_nodes: TypeScriptAstTypeNodeAdapterProtocol,
		expressions: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._type = type;
		this._type_nodes = type_nodes;
		this._expressions = expressions;
	}

	/** Responsibilities: _recursive data type classification_. **/
	public data_type(): boolean {
		const pending: ts.TypeNode[] = [this._type];
		while (pending.length > 0) {
			const type_node = pending.pop();
			if (type_node === undefined) {
				continue;
			}
			if (this.expand_composite(type_node, pending)) {
				continue;
			}
			if (!this.data_member(type_node)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _recursive scalar type classification_. **/
	public scalar_type(): boolean {
		const pending: ts.TypeNode[] = [this._type];
		while (pending.length > 0) {
			const scalar_node = pending.pop();
			if (scalar_node === undefined) {
				continue;
			}
			if (this.expand_composite(scalar_node, pending)) {
				continue;
			}
			if (!this.scalar_member(scalar_node)) {
				return false;
			}
		}
		return true;
	}

	/** Responsibilities: _collection type classification_. **/
	public collection_type(): boolean {
		if (this._type_nodes.is_array_type(this._type)) {
			return true;
		}
		if (this._type.kind === ts.SyntaxKind.TupleType) {
			return true;
		}
		return this._type_nodes.is_type_reference(this._type) && this.collection_type_reference(this._type);
	}
}
