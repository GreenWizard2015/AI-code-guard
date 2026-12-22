import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { TypeScriptInheritedAliasPairs } from "src/rules/typescript/syntax-rules/runtime/aliases/type_script_inherited_alias_pairs";
import type { TypeScriptAliasPairOptions } from "src/rules/typescript/syntax-rules/runtime/aliases/types";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _singular-plural field pairing_, _field type equivalence checks_. **/
export class TypeScriptAliasPair {
	private readonly _property_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly typed_field_error = "Typed field expected.";
	private readonly _inherited_pairs: TypeScriptInheritedAliasPairs;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _retrieval type node field_. **/
	private field_type(field_node: ts.Node): ts.TypeNode {
		if (this._member_declarations.is_property_declaration(field_node)) {
			if (field_node.type !== undefined) {
				return field_node.type;
			}
		}
		if (this._member_declarations.is_property_signature(field_node) && field_node.type !== undefined) {
			return field_node.type;
		}
		throw new Error(this.typed_field_error);
	}

	/** Responsibilities: _resolution textual name field_. **/
	private field_name(field_candidate: ts.Node): string {
		if (!this._property_kinds.has(field_candidate.kind)) {
			return "";
		}
		const is_property = this._member_declarations.is_property_declaration(field_candidate);
		const is_property_signature = this._member_declarations.is_property_signature(field_candidate);
		if (!(is_property || is_property_signature)) {
			return "";
		}
		if (!this._expression_shape.is_identifier(field_candidate.name)) {
			return "";
		}
		return field_candidate.name.text;
	}

	/** Responsibilities: _member owner classification_. **/
	private is_member_owner(candidate: ts.Node): boolean {
		if (this._callable_declarations.is_class_like(candidate)) {
			return true;
		}
		if (this._named_declarations.is_interface_declaration(candidate)) {
			return true;
		}
		return this._type_nodes.is_type_literal(candidate);
	}

	/** Responsibilities: _member owner fields_. **/
	private member_owner_fields(candidate: ts.Node): readonly ts.Node[] {
		if (this._callable_declarations.is_class_like(candidate)) {
			return candidate.members;
		}
		if (this._named_declarations.is_interface_declaration(candidate)) {
			return candidate.members;
		}
		if (this._type_nodes.is_type_literal(candidate)) {
			return candidate.members;
		}
		return [];
	}

	/** Responsibilities: _sibling field lookup_. **/
	private sibling_fields(field_owner: ts.Node): readonly ts.Node[] {
		if (this.is_member_owner(field_owner)) {
			return this.member_owner_fields(field_owner);
		}
		const parent = field_owner.parent;
		if (this.is_member_owner(parent)) {
			return this.member_owner_fields(parent);
		}
		return [];
	}

	/** Responsibilities: _derivation singular plural aliases_. **/
	private alias_names(field_name: string): readonly string[] {
		let singular = field_name;
		if (field_name.endsWith("s")) {
			singular = field_name.slice(0, -1);
		}
		return [singular, `${singular}s`];
	}

	/** Responsibilities: _two-field classification_. **/
	private has_matching_types(fields: ReadonlyMap<string, ts.Node>, names: readonly string[]): boolean {
		const singular_name = names.at(0);
		const plural_name = names.at(1);
		if (singular_name === undefined || plural_name === undefined) {
			return false;
		}
		const singular_field = fields.get(singular_name);
		const plural_field = fields.get(plural_name);
		if (singular_field === undefined || plural_field === undefined) {
			return false;
		}
		if (!this.optional_fields(singular_field, plural_field)) {
			return false;
		}
		const singular_type = this.field_type(singular_field);
		const plural_type = this.field_type(plural_field);
		return this.matching_field_types(singular_type, plural_type);
	}

	/** Responsibilities: _classification both fields optional_. **/
	private optional_fields(singular: ts.Node, plural: ts.Node): boolean {
		if (!this.optional_field(singular)) {
			return false;
		}
		return this.optional_field(plural);
	}

	/** Responsibilities: _singular plural field comparison_. **/
	private matching_field_types(singular: ts.TypeNode, plural: ts.TypeNode): boolean {
		if (!this._type_nodes.is_array_type(plural)) {
			return false;
		}
		return singular.getText() === plural.elementType.getText();
	}

	/** Responsibilities: _indexing sibling fields their_. **/
	private named_fields(field_owner: ts.Node): ReadonlyMap<string, ts.Node> {
		const fields = new Map<string, ts.Node>();
		for (const field of this.sibling_fields(field_owner)) {
			if (this._member_declarations.is_property_declaration(field)) {
				const name = this.field_name(field);
				if (name.length > 0) {
					fields.set(name, field);
				}
				continue;
			}
			if (this._member_declarations.is_property_signature(field)) {
				const name = this.field_name(field);
				if (name.length > 0) {
					fields.set(name, field);
				}
			}
		}
		return fields;
	}

	/** Responsibilities: _field-kind policy ownership_. **/
	public constructor(options: TypeScriptAliasPairOptions) {
		this._property_kinds = options.property_kinds;
		this._member_declarations = options.adapters.declarations.members;
		this._callable_declarations = options.adapters.declarations.callables;
		this._named_declarations = options.adapters.declarations.named;
		this._expression_shape = options.adapters.expressions.shape;
		this._type_nodes = options.adapters.type_nodes;
		this._inherited_pairs = new TypeScriptInheritedAliasPairs(
			(owner) => this.named_fields(owner),
			(fields, names) => this.has_matching_types(fields, names),
			options.adapters,
		);
	}
	/** Responsibilities: _public operation_. **/
	public optional_field(optional_field_candidate: ts.Node): boolean {
		if (this._member_declarations.is_property_declaration(optional_field_candidate)) {
			if (optional_field_candidate.questionToken === undefined) {
				return false;
			}
			return optional_field_candidate.type !== undefined;
		}
		if (this._member_declarations.is_property_signature(optional_field_candidate)) {
			if (optional_field_candidate.questionToken === undefined) {
				return false;
			}
			return optional_field_candidate.type !== undefined;
		}
		return false;
	}

	/** Responsibilities: _reporting singular plural field_. **/
	public alias_pair(alias_candidate: ts.Node): boolean {
		if (this._named_declarations.is_interface_declaration(alias_candidate)) {
			return this._inherited_pairs.inherited_alias_pair(alias_candidate);
		}
		if (!this.optional_field(alias_candidate)) {
			return false;
		}
		const name = this.field_name(alias_candidate);
		if (name.length === 0) {
			return false;
		}
		return this.has_matching_types(this.named_fields(alias_candidate), this.alias_names(name));
	}
}
