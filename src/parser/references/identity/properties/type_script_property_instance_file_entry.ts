import { INSTANCE_PROPERTY_SIDE, STATIC_PROPERTY_SIDE } from "src/constants";
import type { DeclarationPredicatesContract } from "src/parser/analysis/protocols";
import type {
	TypeScriptPropertyInstanceFileEntryContract,
	TypeScriptPropertyInstanceFileEntryOptions,
} from "src/parser/references/identity/properties/protocols";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptPropertySide } from "src/types";
import ts from "typescript";

/** Responsibilities: _property import indexing_, _owner identity preservation_. **/
export class TypeScriptPropertyInstanceFileEntry implements TypeScriptPropertyInstanceFileEntryContract {
	private readonly _node: ts.Node;
	private readonly _owner_file: string;
	private readonly _owner_class: string;
	private readonly _imported_binding_files: ReadonlyMap<string, string>;
	private readonly _files: Map<string, string>;
	private readonly _declaration_predicates: DeclarationPredicatesContract;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _property declaration name lookup_. **/
	private instance_name(): string {
		const node = this._node;
		if (this._members.is_property_declaration(node) || this._members.is_property_signature(node)) {
			if (node.name.kind === ts.SyntaxKind.Identifier) {
				return node.name.text;
			}
			return "";
		}
		if (!this._members.is_parameter(node)) {
			return "";
		}
		if (!this._declaration_predicates.parameter_property(node)) {
			return "";
		}
		if (node.name.kind === ts.SyntaxKind.Identifier) {
			return node.name.text;
		}
		return "";
	}

	/** Responsibilities: _property storage side classification_. **/
	private property_side(): TypeScriptPropertySide {
		const node = this._node;
		if (!this._members.is_property_declaration(node)) {
			return INSTANCE_PROPERTY_SIDE;
		}
		const modifiers = node.modifiers;
		if (modifiers !== undefined && modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword)) {
			return STATIC_PROPERTY_SIDE;
		}
		return INSTANCE_PROPERTY_SIDE;
	}

	/** Responsibilities: _imported property file registration_. **/
	private append_file(binding: string): void {
		if (this._owner_file.length === 0 || this.instance_name().length === 0) {
			return;
		}
		const file = this._imported_binding_files.get(binding);
		if (file === undefined || file.length === 0) {
			return;
		}
		const key = `${this.property_side()}.${this._owner_file}.${this._owner_class}.${this.instance_name()}`;
		this._files.set(key, file);
	}

	/** Responsibilities: _type reference registration_. **/
	private append_reference_type(type: ts.TypeNode): void {
		if (!this._type_nodes.is_type_reference(type)) {
			return;
		}
		if (!this._expressions.is_identifier(type.typeName)) {
			return;
		}
		this.append_file(type.typeName.text);
	}

	/** Responsibilities: _property annotation extraction_. **/
	private append_type_reference(node: ts.Node): void {
		if (this._members.is_property_declaration(node)) {
			this.append_decl_type(node);
			return;
		}
		if (this._members.is_property_signature(node)) {
			this.append_decl_type(node);
			return;
		}
		if (this._members.is_parameter(node)) {
			this.append_decl_type(node);
		}
	}

	/** Responsibilities: _property declaration type traversal_. **/
	private append_decl_type(node: ts.Node): void {
		if (this._members.is_property_declaration(node)) {
			if (node.type !== undefined) {
				this.append_reference_type(node.type);
			}
			return;
		}
		if (this._members.is_property_signature(node)) {
			if (node.type !== undefined) {
				this.append_reference_type(node.type);
			}
			return;
		}
		if (this._members.is_parameter(node)) {
			if (node.type !== undefined) {
				this.append_reference_type(node.type);
			}
		}
	}

	/** Responsibilities: _property import index initialization_. **/
	public constructor(options: TypeScriptPropertyInstanceFileEntryOptions) {
		this._node = options.node;
		this._owner_file = options.owner_file;
		this._owner_class = options.owner_class;
		this._imported_binding_files = options.imported_binding_files;
		this._files = options.files;
		this._declaration_predicates = options.declaration_predicates;
		this._members = options.ast_adapters.declarations.members;
		this._expressions = options.ast_adapters.expressions.shape;
		this._type_nodes = options.ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _property type import collection_. **/
	public append_type(): void {
		this.append_type_reference(this._node);
	}

	/** Responsibilities: _property initializer import collection_. **/
	public append_initializer(): void {
		if (!this._members.is_property_declaration(this._node) && !this._members.is_parameter(this._node)) {
			return;
		}
		const initializer = this._node.initializer;
		if (initializer === undefined) {
			return;
		}
		if (!this._expressions.is_new_expression(initializer)) {
			return;
		}
		if (!this._expressions.is_identifier(initializer.expression)) {
			return;
		}
		this.append_file(initializer.expression.text);
	}
}
