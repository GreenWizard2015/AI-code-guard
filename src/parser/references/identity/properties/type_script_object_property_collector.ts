import { INSTANCE_PROPERTY_SIDE } from "src/constants";
import type { PropertyOwner } from "src/types";
import ts from "typescript";

import type { TypeScriptPropertyStateContract } from "src/model/protocols";
import type { TypeScriptInstanceStoreContract } from "src/model/protocols";
import type { TypeScriptObjectPropertyCollectorContract } from "src/typescript_runtime_protocols";

import type { ObjectPropertyOwnerLookup } from "src/parser/types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { CallableExpressionUnwrapper } from "src/types";

/** Responsibilities: _object property owners resolution_, _property ownership state storage_. **/
export class TypeScriptObjectPropertyCollector implements TypeScriptObjectPropertyCollectorContract {
	private readonly _aliases: Map<string, string>;
	private readonly _property_state: TypeScriptPropertyStateContract;
	private readonly _instances: TypeScriptInstanceStoreContract;
	private readonly _unwrap: CallableExpressionUnwrapper;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	/** Responsibilities: _storage object property owner_. **/
	private store_property(owner_declaration: ts.VariableDeclaration, entry: PropertyOwner): void {
		if (owner_declaration.name.kind !== ts.SyntaxKind.Identifier) {
			return;
		}
		this._property_state.store_object_property(
			{ owner: owner_declaration.name.text, property: entry.property_name, side: INSTANCE_PROPERTY_SIDE },
			entry.owner,
		);
	}

	/** Responsibilities: _identifier property owner resolution_. **/
	private identifier_owner(
		variable_owner: ts.VariableDeclaration,
		property_name: string,
		value: ts.Identifier,
	): PropertyOwner[] {
		const owner = this._instances.instance_owner(value.text, variable_owner);
		if (owner.bound && owner.value.length > 0) {
			return [{ property_name, owner: owner.value }];
		}
		return [{ property_name, owner: value.text }];
	}

	/** Responsibilities: _constructor alias resolution_. **/
	private constructor_owner(expression: ts.Identifier): string {
		const constructor_name = expression.text;
		const owner = this._aliases.get(constructor_name);
		return owner ?? constructor_name;
	}

	/** Responsibilities: _property value owner lookup_. **/
	private value_owners(query: ObjectPropertyOwnerLookup): PropertyOwner[] {
		const value = query.values.at(0);
		if (value === undefined) {
			return [];
		}
		if (this._expression_shape.is_identifier(value)) {
			return this.identifier_owner(query.variable_owner, query.property_name, value);
		}
		if (!this._expression_shape.is_new_expression(value)) {
			return [];
		}
		if (!this._expression_shape.is_identifier(value.expression)) {
			return [];
		}
		return [{ property_name: query.property_name, owner: this.constructor_owner(value.expression) }];
	}

	/** Responsibilities: _initialization aliases property state_, _expression unwrapping initialization_. **/
	public constructor(
		aliases: Map<string, string>,
		property_state: TypeScriptPropertyStateContract,
		instances: TypeScriptInstanceStoreContract,
		unwrap: CallableExpressionUnwrapper,
		expression_shape: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._aliases = aliases;
		this._property_state = property_state;
		this._instances = instances;
		this._unwrap = unwrap;
		this._expression_shape = expression_shape;
	}

	/** Responsibilities: _resolution owners object property_. **/
	public owner_for(variable_owner: ts.VariableDeclaration, property: ts.ObjectLiteralElementLike): PropertyOwner[] {
		if (!this._expression_shape.is_property_assignment(property)) {
			return [];
		}
		if (!this._expression_shape.is_identifier(property.name)) {
			return [];
		}
		return this.value_owners({
			variable_owner,
			property_name: property.name.text,
			values: this._unwrap(property.initializer),
		});
	}

	/** Responsibilities: _aggregation owners object initializer_. **/
	public appended(appended_declaration: ts.VariableDeclaration, initializer: ts.Expression): boolean {
		if (!this._expression_shape.is_object_literal(initializer)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(appended_declaration.name)) {
			return false;
		}
		for (const property of initializer.properties) {
			const entries = this.owner_for(appended_declaration, property);
			for (const entry of entries) {
				this.store_property(appended_declaration, entry);
				break;
			}
		}
		return true;
	}
}
