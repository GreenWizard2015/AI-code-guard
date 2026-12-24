import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleMatchResultAdapterProtocol,
	TypeScriptTypeSyntaxClassifierAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _TypeScript type classification_, _match result construction_. **/
export class TypeScriptTypeSyntaxClassifier implements TypeScriptTypeSyntaxClassifierAdapterProtocol {
	/** Responsibilities: _literal type classification_. **/
	public literal_type_node(
		literal_type_candidate: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.LiteralTypeNode> {
		const matched_values = new Map<boolean, ts.LiteralTypeNode>();
		if (ts.isLiteralTypeNode(literal_type_candidate)) {
			matched_values.set(true, literal_type_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.LiteralTypeNode>({ matched_values });
	}

	/** Responsibilities: _parenthesized type classification_. **/
	public parenthesized_type_node(
		parenthesized_type_candidate: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ParenthesizedTypeNode> {
		const matched_values = new Map<boolean, ts.ParenthesizedTypeNode>();
		if (ts.isParenthesizedTypeNode(parenthesized_type_candidate)) {
			matched_values.set(true, parenthesized_type_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.ParenthesizedTypeNode>({ matched_values });
	}

	/** Responsibilities: _type literal classification_. **/
	public type_literal_node(
		type_literal_candidate: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeLiteralNode> {
		const matched_values = new Map<boolean, ts.TypeLiteralNode>();
		if (ts.isTypeLiteralNode(type_literal_candidate)) {
			matched_values.set(true, type_literal_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.TypeLiteralNode>({ matched_values });
	}

	/** Responsibilities: _intersection type classification_. **/
	public intersection_type_node(
		intersection_type_candidate: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.IntersectionTypeNode> {
		const matched_values = new Map<boolean, ts.IntersectionTypeNode>();
		if (ts.isIntersectionTypeNode(intersection_type_candidate)) {
			matched_values.set(true, intersection_type_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.IntersectionTypeNode>({ matched_values });
	}

	/** Responsibilities: _type reference classification_. **/
	public type_reference_node(
		type_reference_candidate: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeReferenceNode> {
		const matched_values = new Map<boolean, ts.TypeReferenceNode>();
		if (ts.isTypeReferenceNode(type_reference_candidate)) {
			matched_values.set(true, type_reference_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.TypeReferenceNode>({ matched_values });
	}

	/** Responsibilities: _array type classification_. **/
	public array_type_node(array_type_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ArrayTypeNode> {
		const matched_values = new Map<boolean, ts.ArrayTypeNode>();
		if (ts.isArrayTypeNode(array_type_candidate)) {
			matched_values.set(true, array_type_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.ArrayTypeNode>({ matched_values });
	}

	/** Responsibilities: _type query classification_. **/
	public type_query_node(type_query_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeQueryNode> {
		const matched_values = new Map<boolean, ts.TypeQueryNode>();
		if (ts.isTypeQueryNode(type_query_candidate)) {
			matched_values.set(true, type_query_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.TypeQueryNode>({ matched_values });
	}

	/** Responsibilities: _union type classification_. **/
	public union_type_node(union_type_candidate: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.UnionTypeNode> {
		const matched_values = new Map<boolean, ts.UnionTypeNode>();
		if (ts.isUnionTypeNode(union_type_candidate)) {
			matched_values.set(true, union_type_candidate);
		}
		return new TypeScriptModuleMatchResult<ts.UnionTypeNode>({ matched_values });
	}
}
