import type { TypeScriptReferenceShape, TypeScriptTypeDetails } from "src/model/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptTypeNodeContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _primitive type classification_, _type detail extraction_. **/
export class TypeScriptTypeNode implements TypeScriptTypeNodeContract {
	private readonly _node: ts.TypeNode;
	private readonly _primitive_kinds: Set<ts.SyntaxKind>;
	private readonly _type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _classification literal type expression_. **/
	private literal_is_primitive(literal: ts.Expression): boolean {
		if (literal.kind === ts.SyntaxKind.StringLiteral || literal.kind === ts.SyntaxKind.NumericLiteral) {
			return true;
		}
		if (literal.kind === ts.SyntaxKind.BigIntLiteral) {
			return true;
		}
		if (literal.kind === ts.SyntaxKind.TrueKeyword) {
			return true;
		}
		if (literal.kind === ts.SyntaxKind.FalseKeyword) {
			return true;
		}
		return literal.kind === ts.SyntaxKind.NullKeyword;
	}

	/** Responsibilities: _exposure union members empty_. **/
	private union_types(): readonly ts.TypeNode[] {
		if (this._type_node_adapter.is_union_type(this._node)) {
			return this._node.types;
		}
		return [];
	}

	/** Responsibilities: _exposure parenthesized type member_. **/
	private parenthesized_type(): readonly ts.TypeNode[] {
		if (this._type_node_adapter.is_parenthesized_type(this._node)) {
			return [this._node.type];
		}
		return [];
	}

	/** Responsibilities: _normalization type reference name_. **/
	private reference_shape(): TypeScriptReferenceShape {
		let name = "";
		let arguments_list: readonly ts.TypeNode[] = [];
		if (this._type_node_adapter.is_type_reference(this._node)) {
			if (this._type_node_adapter.is_qualified_name(this._node.typeName)) {
				return { name, arguments: arguments_list };
			}
			name = this._node.typeName.text;
			if (this._node.typeArguments) {
				arguments_list = this._node.typeArguments;
			}
		}
		return { name, arguments: arguments_list };
	}

	/** Responsibilities: _classification type node primitive_. **/
	private primitive_node(node: ts.TypeNode): boolean {
		if (this._type_node_adapter.is_literal_type(node) && this.literal_is_primitive(node.literal)) {
			return true;
		}
		if (this._type_node_adapter.is_union_type(node)) {
			return node.types.every((item) => this.primitive_node(item));
		}
		return this._primitive_kinds.has(node.kind);
	}

	/** Responsibilities: _initialization wrapped TypeScript type_. **/
	public constructor(node: ts.TypeNode, type_node_adapter: TypeScriptAstTypeNodeAdapterProtocol) {
		this._primitive_kinds = new Set([
			ts.SyntaxKind.StringKeyword,
			ts.SyntaxKind.NumberKeyword,
			ts.SyntaxKind.BooleanKeyword,
			ts.SyntaxKind.BigIntKeyword,
			ts.SyntaxKind.NullKeyword,
			ts.SyntaxKind.UndefinedKeyword,
		]);
		this._node = node;
		this._type_node_adapter = type_node_adapter;
	}

	/** Responsibilities: _reporting wrapped type primitive_. **/
	public primitive(): boolean {
		return this.primitive_node(this._node);
	}

	/** Responsibilities: _output normalization union parenthesized_. **/
	public details(): TypeScriptTypeDetails {
		const union_types = this.union_types();
		const reference = this.reference_shape();
		return {
			union: union_types.length > 0,
			union_types,
			parenthesized_type: this.parenthesized_type(),
			is_function: this._node.kind === ts.SyntaxKind.FunctionType,
			reference_name: reference.name,
			reference_arguments: reference.arguments,
		};
	}
}
