import { INSTANCE_PROPERTY_SIDE, STATIC_PROPERTY_SIDE } from "src/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstModifierAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptPropertySide } from "src/types";
import ts from "typescript";

/** Responsibilities: _lexical this owner resolution_, _receiver property side classification_. **/
export class TypeScriptThisReceiver {
	private readonly _source_file: ts.SourceFile;
	private readonly _aliases: ReadonlyMap<string, string>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _modifier_adapter: TypeScriptAstModifierAdapterProtocol;

	/** Responsibilities: _this parameter type extraction_. **/
	private this_parameter_type(signature: ts.SignatureDeclaration): string {
		for (const parameter of signature.parameters) {
			if (!this._expression_shape.is_identifier(parameter.name)) {
				continue;
			}
			if (parameter.name.text !== "this") {
				continue;
			}
			if (parameter.type === undefined) {
				continue;
			}
			if (this._type_nodes.is_type_reference(parameter.type)) {
				return parameter.type.typeName.getText(this._source_file);
			}
		}
		return "";
	}

	/** Responsibilities: _receiver alias resolution_. **/
	private receiver_alias(name: string): string {
		const alias = this._aliases.get(name);
		if (alias === undefined) {
			return name;
		}
		return alias;
	}

	/** Responsibilities: _explicit receiver owner resolution_. **/
	private explicit_owner(owner_signature: ts.SignatureDeclaration): string {
		const name = this.this_parameter_type(owner_signature);
		if (name.length === 0) {
			return "";
		}
		const parts = name.split(".");
		const last_part = parts.at(-1);
		if (last_part === undefined) {
			return this.receiver_alias(name);
		}
		return this.receiver_alias(last_part);
	}

	/** Responsibilities: _class method classification_. **/
	private is_class_method(method_signature: ts.SignatureDeclaration): boolean {
		if (this._declaration_callables.is_method_declaration(method_signature)) {
			return true;
		}
		if (this._declaration_callables.is_constructor_declaration(method_signature)) {
			return true;
		}
		if (this._declaration_callables.is_get_accessor(method_signature)) {
			return true;
		}
		return this._declaration_callables.is_set_accessor(method_signature);
	}

	/** Responsibilities: _function receiver resolution_. **/
	private function_owner(owner_candidate: ts.SignatureDeclaration): string {
		const explicit_owner = this.explicit_owner(owner_candidate);
		if (explicit_owner.length > 0) {
			return explicit_owner;
		}
		if (!this.is_class_method(owner_candidate)) {
			return "";
		}
		return this.class_owner(owner_candidate);
	}

	/** Responsibilities: _static member classification_. **/
	private member_side(member: ts.Node): TypeScriptPropertySide {
		if (this._modifier_adapter.static_modifier_present(member)) {
			return STATIC_PROPERTY_SIDE;
		}
		return INSTANCE_PROPERTY_SIDE;
	}

	/** Responsibilities: _receiver boundary resolution_. **/
	private boundary_owner(boundary: ts.Node): string {
		if (this._declaration_callables.is_function_like(boundary)) {
			return this.function_owner(boundary);
		}
		if (this._declaration_callables.is_class_like(boundary)) {
			if (boundary.name !== undefined) {
				return boundary.name.text;
			}
			return "";
		}
		return "";
	}

	/** Responsibilities: _member node classification_. **/
	private is_member_node(candidate: ts.Node): boolean {
		if (this._declaration_members.is_property_declaration(candidate)) {
			return true;
		}
		if (this._declaration_callables.is_method_declaration(candidate)) {
			return true;
		}
		if (this._declaration_callables.is_get_accessor(candidate)) {
			return true;
		}
		return this._declaration_callables.is_set_accessor(candidate);
	}

	/** Responsibilities: _enclosing member side lookup_. **/
	private enclosing_side(origin: ts.Node): TypeScriptPropertySide {
		let current: ts.Node | undefined = origin;
		while (current !== undefined) {
			if (this._declaration_callables.is_class_like(current)) {
				return INSTANCE_PROPERTY_SIDE;
			}
			if (this.is_member_node(current)) {
				return this.member_side(current);
			}
			current = current.parent;
		}
		return INSTANCE_PROPERTY_SIDE;
	}

	/** Responsibilities: _receiver source setup_. **/
	public constructor(
		source_file: ts.SourceFile,
		aliases: ReadonlyMap<string, string>,
		ast_adapters: TypeScriptAstAdapterDependencies,
		modifier_adapter: TypeScriptAstModifierAdapterProtocol,
	) {
		this._source_file = source_file;
		this._aliases = aliases;
		this._expression_shape = ast_adapters.expressions.shape;
		this._declaration_callables = ast_adapters.declarations.callables;
		this._declaration_members = ast_adapters.declarations.members;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._modifier_adapter = modifier_adapter;
	}

	/** Responsibilities: _enclosing class owner lookup_. **/
	public class_owner(class_lookup: ts.Node): string {
		let current: ts.Node | undefined = class_lookup.parent;
		while (current !== undefined) {
			if (this._declaration_callables.is_class_like(current)) {
				if (current.name !== undefined) {
					return current.name.text;
				}
				return "";
			}
			current = current.parent;
		}
		return "";
	}

	/** Responsibilities: _this receiver static-instance side_. **/
	public side(expression: ts.Expression): TypeScriptPropertySide {
		if (expression.kind !== ts.SyntaxKind.ThisKeyword) {
			return INSTANCE_PROPERTY_SIDE;
		}
		return this.enclosing_side(expression.parent);
	}

	/** Responsibilities: _this expression owner lookup_. **/
	public owner(expression: ts.Expression): string {
		let current: ts.Node | undefined = expression.parent;
		while (current !== undefined) {
			if (this._declaration_callables.is_arrow_function(current)) {
				current = current.parent;
				continue;
			}
			if (this._declaration_callables.is_function_like(current)) {
				return this.boundary_owner(current);
			}
			if (this._declaration_callables.is_class_like(current)) {
				return this.boundary_owner(current);
			}
			current = current.parent;
		}
		return "";
	}
}
