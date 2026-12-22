import type { StringSetMap } from "src/analysis_types";
import type { TypeScriptTypedCallableBindingsAdapters } from "src/parser/typescript-aliases/callables/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptCallableTypePropertiesContract,
	TypeScriptTypedCallableBindingsContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _typed callables_, _binding metadata_. **/
export class TypeScriptTypedCallableBindings implements TypeScriptTypedCallableBindingsContract {
	private readonly _objects: StringSetMap;
	private readonly _interfaces: StringSetMap;
	private readonly _type_properties: TypeScriptCallableTypePropertiesContract;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _include_arm_properties: boolean;

	/** Responsibilities: _inherited callable property extension_. **/
	private append_inherited_properties(properties: Set<string>, heritage: ts.ExpressionWithTypeArguments): void {
		if (!this._expressions.is_identifier(heritage.expression)) {
			return;
		}
		const inherited = this._interfaces.get(heritage.expression.text);
		if (inherited === undefined) {
			return;
		}
		for (const property of inherited) {
			properties.add(property);
		}
	}

	/** Responsibilities: _composite member properties_. **/
	private composite_part_properties(part: ts.TypeNode): Set<string> {
		if (this._type_nodes.is_type_literal(part)) {
			return this._type_properties.object_properties(part);
		}
		if (this._type_nodes.is_type_reference(part)) {
			return this.referenced_type_properties(part);
		}
		return new Set<string>();
	}

	/** Responsibilities: _composite property collection_. **/
	private intersection_properties(type: ts.IntersectionTypeNode): Set<string> {
		const properties = new Set<string>();
		for (const part of type.types) {
			for (const property of this.composite_part_properties(part)) {
				properties.add(property);
			}
		}
		return properties;
	}

	/** Responsibilities: _union callable property intersection_. **/
	private union_properties(type: ts.UnionTypeNode): Set<string> {
		const first_part = type.types.at(0);
		if (first_part === undefined) {
			return new Set<string>();
		}
		const common_properties = new Set(this.composite_part_properties(first_part));
		for (const part of type.types.slice(1)) {
			const part_properties = this.composite_part_properties(part);
			for (const property of common_properties) {
				if (!part_properties.has(property)) {
					common_properties.delete(property);
				}
			}
		}
		return common_properties;
	}

	/** Responsibilities: _possible union callable properties_. **/
	private union_arm_properties(type: ts.UnionTypeNode): Set<string> {
		const properties = new Set<string>();
		for (const part of type.types) {
			for (const property of this.composite_part_properties(part)) {
				properties.add(property);
			}
		}
		return properties;
	}

	/** Responsibilities: _callable declaration property indexing_. **/
	private append_interface(node: ts.InterfaceDeclaration): void {
		const properties = this._type_properties.interface_properties(node);
		if (node.heritageClauses !== undefined) {
			for (const clause of node.heritageClauses) {
				for (const heritage of clause.types) {
					this.append_inherited_properties(properties, heritage);
				}
			}
		}
		if (properties.size > 0) {
			this._interfaces.set(node.name.text, properties);
		}
	}

	/** Responsibilities: _referenced type properties_. **/
	private referenced_type_properties(type_reference: ts.TypeReferenceNode): Set<string> {
		if (!this._expressions.is_identifier(type_reference.typeName)) {
			return new Set<string>();
		}
		return this._interfaces.get(type_reference.typeName.text) ?? new Set<string>();
	}

	/** Responsibilities: _type alias property registration_. **/
	private append_type_alias(node: ts.TypeAliasDeclaration): void {
		let properties = this.variable_properties(node.type);
		if (this._type_nodes.is_intersection_type(node.type)) {
			properties = this.intersection_properties(node.type);
		}
		if (this._type_nodes.is_union_type(node.type)) {
			if (this._include_arm_properties) {
				properties = this.union_arm_properties(node.type);
			} else {
				properties = this.union_properties(node.type);
			}
		}
		if (properties.size > 0) {
			this._interfaces.set(node.name.text, properties);
		}
	}

	/** Responsibilities: _class property registration_. **/
	private append_class(node: ts.ClassDeclaration): void {
		if (node.name === undefined) {
			return;
		}
		const properties = this._type_properties.class_properties(node);
		if (node.heritageClauses !== undefined) {
			for (const clause of node.heritageClauses) {
				for (const heritage of clause.types) {
					this.append_inherited_properties(properties, heritage);
				}
			}
		}
		if (properties.size > 0) {
			this._interfaces.set(node.name.text, properties);
		}
	}

	/** Responsibilities: _typed variable property resolution_. **/
	private variable_properties(variable_type: ts.TypeNode): Set<string> {
		if (this._type_nodes.is_type_reference(variable_type)) {
			return this.referenced_type_properties(variable_type);
		}
		if (this._type_nodes.is_type_literal(variable_type)) {
			return this._type_properties.object_properties(variable_type);
		}
		return new Set<string>();
	}

	/** Responsibilities: _callable binding analysis initialization_. **/
	public constructor(
		objects: StringSetMap,
		interfaces: StringSetMap,
		type_properties: TypeScriptCallableTypePropertiesContract,
		ast_adapters: TypeScriptTypedCallableBindingsAdapters,
		include_arm_properties = false,
	) {
		this._objects = objects;
		this._interfaces = interfaces;
		this._type_properties = type_properties;
		this._expressions = ast_adapters.expressions.shape;
		this._callables = ast_adapters.declarations.callables;
		this._named_declarations = ast_adapters.declarations.named;
		this._type_nodes = ast_adapters.type_nodes;
		this._include_arm_properties = include_arm_properties;
	}

	/** Responsibilities: _callable declaration property indexing_. **/
	public declaration(node: ts.Node): void {
		if (this._named_declarations.is_interface_declaration(node)) {
			this.append_interface(node);
			return;
		}
		if (this._named_declarations.is_type_alias(node)) {
			this.append_type_alias(node);
			return;
		}
		if (this._callables.is_class_declaration(node)) {
			this.append_class(node);
		}
	}

	/** Responsibilities: _typed callable variable registration_. **/
	public variable(node: ts.VariableDeclaration): void {
		if (!this._expressions.is_identifier(node.name)) {
			return;
		}
		if (node.type === undefined) {
			return;
		}
		const properties = this.variable_properties(node.type);
		if (properties.size > 0) {
			this._objects.set(node.name.text, properties);
		}
	}
}
