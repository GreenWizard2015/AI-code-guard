import { UNDEFINED_TYPE_NAME } from "src/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { NullableTypeRulesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _nullable type boundary classification_, _explicit nullish annotation checks_. **/
export class NullableTypeRules implements NullableTypeRulesContract {
	private readonly _nullish_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _classification node optional type_. **/
	private is_optional_boundary(declaration_candidate: ts.Node): boolean {
		if (this._member_declarations.is_property_declaration(declaration_candidate)) {
			// Continue with the shared optional-boundary checks.
		} else if (this._member_declarations.is_property_signature(declaration_candidate)) {
			// Continue with the shared optional-boundary checks.
		} else if (!this._member_declarations.is_parameter(declaration_candidate)) {
			return false;
		}
		if (declaration_candidate.questionToken === undefined || declaration_candidate.type === undefined) {
			return false;
		}
		return true;
	}

	/** Responsibilities: _classification node nullish type_. **/
	private is_nullish_boundary(property_declaration: ts.Node): boolean {
		const is_property_declaration = this._member_declarations.is_property_declaration(property_declaration);
		const is_property_signature = this._member_declarations.is_property_signature(property_declaration);
		if (!is_property_declaration && !is_property_signature) {
			return false;
		}
		if (property_declaration.type === undefined) {
			return false;
		}
		return this.nullish_type(property_declaration.type);
	}

	/** Responsibilities: _classification union contains nullish_. **/
	private nullable_parent(union_candidate: ts.Node): ts.Node {
		let parent = union_candidate.parent;
		while (this._type_nodes.is_parenthesized_type(parent)) {
			parent = parent.parent;
		}
		return parent;
	}

	/** Responsibilities: _classification union contains nullish_. **/
	private is_nullable_union(union_candidate: ts.Node): boolean {
		if (!this._type_nodes.is_union_type(union_candidate)) {
			return false;
		}
		const parent = this.nullable_parent(union_candidate);
		if (!this.is_nullable_parent(parent)) {
			return false;
		}
		if (!union_candidate.types.some((type) => this.nullish_type(type))) {
			return false;
		}
		return union_candidate.types.some((type) => !this.nullish_type(type));
	}

	/** Responsibilities: _classification parent node allows_. **/
	private is_nullable_parent(parent_candidate: ts.Node): boolean {
		const is_parameter = this._member_declarations.is_parameter(parent_candidate);
		const is_property_declaration = this._member_declarations.is_property_declaration(parent_candidate);
		if (is_parameter || is_property_declaration) {
			return true;
		}
		const is_property_signature = this._member_declarations.is_property_signature(parent_candidate);
		const is_function_like = this._callable_declarations.is_function_like(parent_candidate);
		if (is_property_signature || is_function_like) {
			return true;
		}
		return this._member_declarations.is_method_signature(parent_candidate);
	}

	/** Responsibilities: _nullable type policy ownership_. **/
	public constructor(nullish_kinds: ReadonlySet<ts.SyntaxKind>, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._nullish_kinds = nullish_kinds;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shapes = ast_adapters.expressions.shape;
	}
	/** Responsibilities: _public operation_. **/
	public nullish_type(type_candidate: ts.TypeNode): boolean {
		if (this._nullish_kinds.has(type_candidate.kind)) {
			return true;
		}
		if (this._type_nodes.is_literal_type(type_candidate)) {
			return type_candidate.literal.kind === ts.SyntaxKind.NullKeyword;
		}
		if (!this._type_nodes.is_type_reference(type_candidate)) {
			return false;
		}
		if (!this._expression_shapes.is_identifier(type_candidate.typeName)) {
			return false;
		}
		return type_candidate.typeName.text === UNDEFINED_TYPE_NAME;
	}

	/** Responsibilities: _reporting node permitted nullable_. **/
	public nullable_type(type_boundary: ts.Node): boolean {
		if (this.is_optional_boundary(type_boundary)) {
			return true;
		}
		if (this.is_nullish_boundary(type_boundary)) {
			return true;
		}
		return this.is_nullable_union(type_boundary);
	}
}
