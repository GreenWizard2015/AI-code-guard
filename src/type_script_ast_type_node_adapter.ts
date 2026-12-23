import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import ts from "typescript";

/** Responsibilities: _type node classification_, _type structure narrowing_. **/
export class TypeScriptAstTypeNodeAdapter implements TypeScriptAstTypeNodeAdapterProtocol {
	/** Responsibilities: _unknown type node construction_. **/
	public unknown_type_node(): ts.KeywordTypeNode {
		return ts.factory.createKeywordTypeNode(ts.SyntaxKind.UnknownKeyword);
	}

	/** Responsibilities: _type node detection_. **/
	public is_type_node(node: ts.Node): node is ts.TypeNode {
		return ts.isTypeNode(node);
	}

	/** Responsibilities: _type literal detection_. **/
	public is_type_literal(node: ts.Node): node is ts.TypeLiteralNode {
		return ts.isTypeLiteralNode(node);
	}

	/** Responsibilities: _type parameter lookup_. **/
	public mapped_type_parameters(node: ts.Node): readonly ts.TypeParameterDeclaration[] {
		if (!ts.isMappedTypeNode(node)) {
			return [];
		}
		return [node.typeParameter];
	}

	/** Responsibilities: _array type detection_. **/
	public is_array_type(node: ts.Node): node is ts.ArrayTypeNode {
		return ts.isArrayTypeNode(node);
	}

	/** Responsibilities: _intersection type detection_. **/
	public is_intersection_type(node: ts.Node): node is ts.IntersectionTypeNode {
		return ts.isIntersectionTypeNode(node);
	}

	/** Responsibilities: _type operator classification_. **/
	public type_operator_operation(node: ts.Node): string {
		if (!ts.isTypeOperatorNode(node)) {
			return "";
		}
		if (node.operator === ts.SyntaxKind.KeyOfKeyword) {
			return "keyof";
		}
		return "";
	}

	/** Responsibilities: _literal type detection_. **/
	public is_literal_type(node: ts.Node): node is ts.LiteralTypeNode {
		return ts.isLiteralTypeNode(node);
	}

	/** Responsibilities: _parenthesized type detection_. **/
	public is_parenthesized_type(node: ts.Node): node is ts.ParenthesizedTypeNode {
		return ts.isParenthesizedTypeNode(node);
	}

	/** Responsibilities: _qualified name detection_. **/
	public is_qualified_name(node: ts.Node): node is ts.QualifiedName {
		return ts.isQualifiedName(node);
	}

	/** Responsibilities: _type reference detection_. **/
	public is_type_reference(node: ts.Node): node is ts.TypeReferenceNode {
		return ts.isTypeReferenceNode(node);
	}

	/** Responsibilities: _union type detection_. **/
	public is_union_type(node: ts.Node): node is ts.UnionTypeNode {
		return ts.isUnionTypeNode(node);
	}
}
