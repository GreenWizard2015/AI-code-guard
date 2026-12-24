import { INSTANCE_PROPERTY_SIDE, STATIC_PROPERTY_SIDE } from "src/constants";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { CallOwnerResolverContract, TypeScriptPropertyContext } from "src/model/protocols";
import { TypeScriptReferenceQueryKind } from "src/model/types";
import type { DeclarationPredicatesContract } from "src/parser/analysis/protocols";
import type {
	TypeScriptPropertyNodeCollectorContract,
	TypeScriptPropertyNodeCollectorOptions,
} from "src/parser/references/identity/properties/protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptReferenceBindingContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _property declaration ownership_, _initializer owner resolution_. **/
export class TypeScriptPropertyNodeCollector implements TypeScriptPropertyNodeCollectorContract {
	private readonly _properties: Map<string, string>;
	private readonly _reference_binding: TypeScriptReferenceBindingContract;
	private readonly _call_owner: CallOwnerResolverContract;
	private readonly _declaration_predicates: DeclarationPredicatesContract;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _modifiers: TypeScriptAstModifierAdapterProtocol;

	/** Responsibilities: _typed parameter property recording_. **/
	private append_parameter(
		parameter_node: ts.ParameterDeclaration,
		parameter_context: TypeScriptPropertyContext,
	): void {
		if (parameter_node.name.kind !== ts.SyntaxKind.Identifier) {
			return;
		}
		if (parameter_node.type !== undefined) {
			this.append_named(parameter_node.name, parameter_node.type, parameter_context);
		}
		this.append_initialized(parameter_node, parameter_context);
	}

	/** Responsibilities: _named property state_. **/
	private append_named(name: ts.PropertyName, type: ts.TypeNode, named_context: TypeScriptPropertyContext): void {
		const json_adapter = new NodeRuntimeAdapter();
		if (name.kind !== ts.SyntaxKind.Identifier) {
			return;
		}
		const type_name = this._reference_binding.resolved_reference_name(type);
		if (type_name) {
			this._properties.set(json_adapter.encode([named_context.side, named_context.owner, name.text]), type_name);
		}
	}

	/** Responsibilities: _property initializer classification_. **/
	private append_initialized(initialized_node: ts.Node, initializer_context: TypeScriptPropertyContext): void {
		const is_property_declaration = this._members.is_property_declaration(initialized_node);
		const is_parameter = this._members.is_parameter(initialized_node);
		const has_initializable_declaration = is_property_declaration || is_parameter;
		if (!has_initializable_declaration) {
			return;
		}
		if (!initialized_node.initializer || initialized_node.name.kind !== ts.SyntaxKind.Identifier) {
			return;
		}
		if (this._expressions.is_call_expression(initialized_node.initializer)) {
			this.append_call_initializer(initialized_node.name.text, initialized_node.initializer, initializer_context);
			return;
		}
		if (this._expressions.is_new_expression(initialized_node.initializer)) {
			this.append_new_initializer(initialized_node.name.text, initialized_node.initializer, initializer_context);
		}
	}

	/** Responsibilities: _call initializer ownership_. **/
	private append_call_initializer(
		name: string,
		initializer: ts.CallExpression,
		call_context: TypeScriptPropertyContext,
	): void {
		const json_adapter = new NodeRuntimeAdapter();
		const resolution = this._call_owner.resolve_reference({
			kind: TypeScriptReferenceQueryKind.CallOwner,
			expression: initializer.expression,
			owner: call_context.owner,
		});
		const owner = resolution.owner();
		if (owner) {
			this._properties.set(json_adapter.encode([call_context.side, call_context.owner, name]), owner);
		}
	}

	/** Responsibilities: _constructor initializer ownership_. **/
	private append_new_initializer(
		name: string,
		initializer: ts.NewExpression,
		new_context: TypeScriptPropertyContext,
	): void {
		const json_adapter = new NodeRuntimeAdapter();
		const owner = this._reference_binding.new_expression_owner(initializer);
		if (owner.length > 0) {
			this._properties.set(json_adapter.encode([new_context.side, new_context.owner, name]), owner);
		}
	}

	/** Responsibilities: _property declaration recording_. **/
	private append_property(property_node: ts.PropertyDeclaration, declaration_context: TypeScriptPropertyContext): void {
		const property_context = this.property_context(property_node, declaration_context);
		if (property_node.type !== undefined) {
			this.append_named(property_node.name, property_node.type, property_context);
		}
		this.append_initialized(property_node, property_context);
	}

	/** Responsibilities: _property signature recording_. **/
	private append_signature(signature_node: ts.Node, signature_context: TypeScriptPropertyContext): boolean {
		if (this._callables.is_get_accessor(signature_node)) {
			const getter_context = this.property_context(signature_node, signature_context);
			if (signature_node.type !== undefined) {
				this.append_named(signature_node.name, signature_node.type, getter_context);
			}
			return true;
		}
		if (!this._members.is_property_signature(signature_node)) {
			return false;
		}
		if (signature_node.type !== undefined) {
			this.append_named(signature_node.name, signature_node.type, {
				owner: signature_context.owner,
				side: INSTANCE_PROPERTY_SIDE,
			});
		}
		return true;
	}

	/** Responsibilities: _property-side context creation_. **/
	private property_context(node: ts.Node, base: TypeScriptPropertyContext): TypeScriptPropertyContext {
		const is_static = this._modifiers.static_modifier_present(node);
		let side = INSTANCE_PROPERTY_SIDE;
		if (is_static) {
			side = STATIC_PROPERTY_SIDE;
		}
		return { owner: base.owner, side };
	}

	/** Responsibilities: _property node collector initialization_. **/
	public constructor(
		options: TypeScriptPropertyNodeCollectorOptions,
		declaration_predicates: DeclarationPredicatesContract,
	) {
		this._properties = options.properties;
		this._reference_binding = options.reference_binding;
		this._call_owner = options.call_owner;
		this._declaration_predicates = declaration_predicates;
		this._members = options.ast_adapters.declarations.members;
		this._callables = options.ast_adapters.declarations.callables;
		this._named = options.ast_adapters.declarations.named;
		this._expressions = options.ast_adapters.expressions.shape;
		this._modifiers = options.ast_adapters.compiler.modifiers;
	}

	/** Responsibilities: _property owner context_. **/
	public owner_context(owner_node: ts.Node, inherited_context: TypeScriptPropertyContext): TypeScriptPropertyContext {
		if (this._callables.is_class_declaration(owner_node) || this._callables.is_class_expression(owner_node)) {
			if (owner_node.name !== undefined) {
				return { owner: owner_node.name.text, side: inherited_context.side };
			}
			return inherited_context;
		}
		if (this._named.is_interface_declaration(owner_node) || this._named.is_type_alias(owner_node)) {
			return { owner: owner_node.name.text, side: inherited_context.side };
		}
		return inherited_context;
	}

	/** Responsibilities: _property node dispatch_. **/
	public append_node(visited_node: ts.Node, append_context: TypeScriptPropertyContext): void {
		if (this._members.is_property_declaration(visited_node)) {
			this.append_property(visited_node, append_context);
			return;
		}
		if (this.append_signature(visited_node, append_context)) {
			return;
		}
		if (!this._members.is_parameter(visited_node)) {
			return;
		}
		if (this._declaration_predicates.parameter_property(visited_node)) {
			this.append_parameter(visited_node, append_context);
		}
	}
}
