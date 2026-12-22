import type { TypeScriptInstanceStoreContract, TypeScriptPropertyStateContract } from "src/model/protocols";
import type { DestructuredAlias } from "src/model/types";
import { TypeScriptReferenceQueryKind } from "src/model/types";
import type { TypeScriptVariableInstanceAliasOptions } from "src/parser/references/identity/instances/protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { InstanceAliasResolversContract } from "src/types";
import type { TypeScriptCallReturnAnalysisContract } from "src/typescript_analysis_protocols";
import type { TypeScriptReferenceBindingContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectPropertyCollectorContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _single variable alias classification_, _binding alias registration_. **/
export class TypeScriptVariableInstanceAlias {
	private readonly _node: ts.VariableDeclaration;
	private readonly _owner: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _instances: TypeScriptInstanceStoreContract;
	private readonly _properties: TypeScriptPropertyStateContract;
	private readonly _resolvers: InstanceAliasResolversContract;
	private readonly _object_properties: TypeScriptObjectPropertyCollectorContract;
	private readonly _reference_helpers: TypeScriptReferenceBindingContract;
	private readonly _call_return_analysis: TypeScriptCallReturnAnalysisContract;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _variable binding name collection_. **/
	private binding_names(name: ts.BindingName): readonly string[] {
		if (this._expression_shape.is_identifier(name)) {
			return [name.text];
		}
		const names: string[] = [];
		for (const element of name.elements) {
			if (element.kind === ts.SyntaxKind.BindingElement) {
				names.push(...this.binding_names(element.name));
			}
		}
		return names;
	}

	/** Responsibilities: _destructured alias registration_. **/
	private append_destructured_bindings(aliases: readonly DestructuredAlias[]): void {
		const resolved_names = new Set(aliases.map((alias) => alias.name));
		for (const name of this.binding_names(this._node.name)) {
			if (!resolved_names.has(name)) {
				this._instances.add(name, "", this._node);
			}
		}
		for (const alias of aliases) {
			this._instances.add(alias.name, alias.owner, this._node);
		}
	}

	/** Responsibilities: _destructured initializer alias registration_. **/
	private append_destructured_initializer(binding_pattern: ts.BindingPattern, source_expression: ts.Expression): void {
		let aliases: readonly DestructuredAlias[] = [];
		if (binding_pattern.kind === ts.SyntaxKind.ObjectBindingPattern) {
			aliases = this._properties.destructured_aliases(
				binding_pattern,
				this._source_file,
				source_expression,
				this._owner,
			);
		}
		this.append_destructured_bindings(aliases);
	}

	/** Responsibilities: _call owner binding_. **/
	private append_call_owner(initializer: ts.CallExpression): boolean {
		const resolved_owner = this._resolvers
			.resolve_reference({
				kind: TypeScriptReferenceQueryKind.CallOrPropertyOwner,
				expression: initializer.expression,
				owner: this._owner,
			})
			.owner();
		if (!resolved_owner) {
			return false;
		}
		this._instances.add(this._node.name.getText(this._source_file), resolved_owner, this._node);
		return true;
	}

	/** Responsibilities: _identifier alias registration_. **/
	private append_reference_alias(identifier: ts.Identifier): boolean {
		const owner = this._instances.instance_owner(identifier.text, identifier);
		if (!owner.bound) {
			return false;
		}
		this._instances.add(this._node.name.getText(this._source_file), owner.value, this._node);
		return true;
	}

	/** Responsibilities: _instance alias registration_. **/
	private append_instance_alias(expression: ts.Expression): boolean {
		if (this._reference_helpers.new_instance(this._node, expression)) {
			return true;
		}
		this._object_properties.appended(this._node, expression);
		if (this._expression_shape.is_call_expression(expression)) {
			return this.append_call_owner(expression);
		}
		return false;
	}


	/** Responsibilities: _destructured initializer alias registration_. **/
	private append_binding_initializer(binding_name: ts.BindingName, initializer: ts.Expression): boolean {
		if (this._member_declarations.is_object_pattern(binding_name)) {
			this.append_destructured_initializer(binding_name, initializer);
			return true;
		}
		if (this._member_declarations.is_array_pattern(binding_name)) {
			this.append_destructured_initializer(binding_name, initializer);
			return true;
		}
		return false;
	}

	/** Responsibilities: _reference owner resolution_, _instance alias recording_. **/
	public constructor(context: TypeScriptVariableInstanceAliasOptions) {
		this._node = context.node;
		this._owner = context.owner;
		this._source_file = context.shared.source_file;
		this._instances = context.shared.instances;
		this._properties = context.shared.properties;
		this._resolvers = context.shared.resolvers;
		this._object_properties = context.object_properties;
		this._reference_helpers = context.reference_helpers;
		this._call_return_analysis = context.shared.call_return_analysis;
		this._expression_shape = context.shared.expression_shape;
		this._member_declarations = context.shared.member_declarations;
	}

	/** Responsibilities: _variable initializer alias registration_. **/
	public append_initializer(initializer: ts.Expression): boolean {
		const binding_name = this._node.name;
		if (this.append_binding_initializer(binding_name, initializer)) {
			return true;
		}
		const identifier_alias = this._expression_shape.is_identifier(binding_name)
			&& this._expression_shape.is_identifier(initializer);
		if (identifier_alias) {
			const alias_recorded = this.append_reference_alias(initializer);
			if (alias_recorded) {
				return true;
			}
		}
		return this.append_instance_alias(initializer);
	}

	/** Responsibilities: _declared variable alias registration_. **/
	public append_declared_type(): boolean {
		if (this._node.type === undefined) {
			return false;
		}
		const type_name = this._reference_helpers.resolved_reference_name(this._node.type);
		if (!type_name) {
			return false;
		}
		this._instances.add(this._node.name.getText(this._source_file), type_name, this._node);
		return true;
	}

	/** Responsibilities: _unresolved variable alias registration_. **/
	public append_unresolved(): void {
		for (const name of this.binding_names(this._node.name)) {
			this._instances.add(name, "", this._node);
		}
	}

	/** Responsibilities: _variable alias classification_. **/
	public append(): void {
		const source_initializer = this._node.initializer;
		if (source_initializer !== undefined) {
			const initializer = this._call_return_analysis.unwrapped_expression(source_initializer);
			if (this.append_initializer(initializer)) {
				return;
			}
		}
		if (this.append_declared_type()) {
			return;
		}
		this.append_unresolved();
	}
}
