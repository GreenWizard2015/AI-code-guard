import ts from "typescript";

import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { PROPERTY_STATE_OPTIONAL, PROPERTY_STATE_REQUIRED, PROPERTY_STATE_UNKNOWN } from "src/rules/constants";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { AstPropertySourcesContract, AstPropertyTypeAdapters } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _property state_, _type reference state_. **/
export class AstPropertyTypeQuery {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _unbounded_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _sources: AstPropertySourcesContract;
	private readonly _property: string;
	private readonly _seen: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _identification undefined type_. **/
	private contains_undefined(member_type: ts.TypeNode): boolean {
		if (this._unbounded_kinds.has(member_type.kind)) {
			return true;
		}
		if (this._type_nodes.is_parenthesized_type(member_type)) {
			return this.contains_undefined(member_type.type);
		}
		if (!this._type_nodes.is_union_type(member_type)) {
			return false;
		}
		return member_type.types.some((item) => this.contains_undefined(item));
	}

	/** Responsibilities: _resolution literal property state_. **/
	private literal_state(type: ts.TypeLiteralNode): string {
		for (const member of type.members) {
			const state = this._typescript.member_declaration.property_signature(member).visit(
				(property) => {
					if (this._expression_names.static_property_name(property.name) === this._property) {
						return this.state_for_member(property);
					}
					return PROPERTY_STATE_UNKNOWN;
				},
				() => PROPERTY_STATE_UNKNOWN,
			);
			if (state !== PROPERTY_STATE_UNKNOWN) {
				return state;
			}
		}
		return PROPERTY_STATE_UNKNOWN;
	}

	/** Responsibilities: _resolution intersection property state_. **/
	private intersection_state(type: ts.IntersectionTypeNode): string {
		let found = PROPERTY_STATE_UNKNOWN;
		for (const item of type.types) {
			const state = this.type_state(item);
			if (state === PROPERTY_STATE_REQUIRED) {
				return state;
			}
			if (state === PROPERTY_STATE_OPTIONAL) {
				found = state;
			}
		}
		return found;
	}

	/** Responsibilities: _resolution referenced property state_. **/
	private reference_state(type: ts.TypeReferenceNode): string {
		const key = this._sources.declaration_key(type.getSourceFile().fileName, type.typeName.getText());
		if (key.length === 0) {
			return PROPERTY_STATE_UNKNOWN;
		}
		if (this._seen.has(key)) {
			return PROPERTY_STATE_UNKNOWN;
		}
		if (!this._sources.declaration_exists(key)) {
			return PROPERTY_STATE_UNKNOWN;
		}
		this._seen.add(key);
		return this.declaration_state(this._sources.declaration(key));
	}

	/** Responsibilities: _resolution declaration property state_. **/
	private declaration_state(declaration_node: ts.Declaration): string {
		return this._typescript.member_declaration.type_alias_declaration(declaration_node).visit(
			(type_alias) => this.type_state(type_alias.type),
			() =>
				this._typescript.callable_declaration.interface_declaration(declaration_node).visit(
					(interface_declaration) => this.interface_state(interface_declaration),
					() => PROPERTY_STATE_UNKNOWN,
				),
		);
	}

	/** Responsibilities: _resolution interface property state_. **/
	private interface_state(type: ts.InterfaceDeclaration): string {
		for (const member of type.members) {
			const state = this._typescript.member_declaration.property_signature(member).visit(
				(property) => {
					if (this._expression_names.static_property_name(property.name) === this._property) {
						return this.state_for_member(property);
					}
					return PROPERTY_STATE_UNKNOWN;
				},
				() => PROPERTY_STATE_UNKNOWN,
			);
			if (state !== PROPERTY_STATE_UNKNOWN) {
				return state;
			}
		}
		return PROPERTY_STATE_UNKNOWN;
	}

	/** Responsibilities: _resolution type property state_. **/
	private type_state(declared_type: ts.TypeNode): string {
		if (this._type_nodes.is_parenthesized_type(declared_type)) {
			return this.type_state(declared_type.type);
		}
		if (this._type_nodes.is_type_literal(declared_type)) {
			return this.literal_state(declared_type);
		}
		if (this._type_nodes.is_intersection_type(declared_type)) {
			return this.intersection_state(declared_type);
		}
		if (!this._type_nodes.is_type_reference(declared_type)) {
			return PROPERTY_STATE_UNKNOWN;
		}
		return this.reference_state(declared_type);
	}

	/** Responsibilities: _resolver dependencies_, _field state cache context_. **/
	public constructor(
		sources: AstPropertySourcesContract,
		property: string,
		expression_names: ExpressionNamesContract,
		ast_adapters: AstPropertyTypeAdapters,
	) {
		this._expression_names = expression_names;
		this._typescript = ast_adapters.expressions.typescript;
		this._type_nodes = ast_adapters.type_nodes;
		this._unbounded_kinds = new Set([
			ts.SyntaxKind.AnyKeyword,
			ts.SyntaxKind.UnknownKeyword,
			ts.SyntaxKind.UndefinedKeyword,
			ts.SyntaxKind.VoidKeyword,
		]);
		this._sources = sources;
		this._property = property;
		this._seen = new Set<string>();
	}

	/** Responsibilities: _property member state_. **/
	public state_for_member(member: ts.PropertySignature): string {
		if (member.questionToken !== undefined || member.type === undefined) {
			return PROPERTY_STATE_OPTIONAL;
		}
		if (this.contains_undefined(member.type)) {
			return PROPERTY_STATE_OPTIONAL;
		}
		return PROPERTY_STATE_REQUIRED;
	}

	/** Responsibilities: _binding property state resolution_. **/
	public state(base: ts.Identifier): string {
		return this.type_state(this._sources.binding_type(base));
	}
}
