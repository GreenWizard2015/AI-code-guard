import type { StaticKeyCollectionState } from "src/model_types";
import { FoundObjectLookup } from "src/parser/found_object_lookup";
import { MissingObjectLookup } from "src/parser/missing_object_lookup";
import type { TypeScriptStaticKeyAliasesOptions } from "src/parser/static_expression_types";
import { TypeScriptStaticObjectValues } from "src/parser/type_script_static_object_values";
import type { ObjectLookupContract } from "src/parser/types";
import { TypeScriptStaticKeyState } from "src/parser/typescript-aliases/callables/type_script_static_key_state";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstObjectLiteralFactoryAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleCallableDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
	TypeScriptStaticKeyAliasesContract,
} from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _static key alias lookup_, _object property value resolution_. **/
export class TypeScriptStaticKeyAliases implements TypeScriptStaticKeyAliasesContract {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _static_expression_values: StaticExpressionValuesContract;
	private readonly _object_literals: TypeScriptAstObjectLiteralFactoryAdapterProtocol;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _callable_declarations: TypeScriptModuleCallableDeclarationAdapterProtocol;

	/** Responsibilities: _scope static key collection_. **/
	private collect_scope_state(scope_to_collect: ts.Node): StaticKeyCollectionState {
		const scope_state = new TypeScriptStaticKeyState({
			scope: scope_to_collect,
			declaration_index: this._declaration_index,
			expression_names: this._expression_names,
			expression_aliases: this._expression_aliases,
			static_expression_values: this._static_expression_values,
			object_literals: this._object_literals,
			expression_adapters: this._expression_adapters,
		});
		return scope_state.collect();
	}

	/** Responsibilities: _static object property lookup_. **/
	private object_property_value(object: ts.Expression, property_name: string, scopes: readonly ts.Node[]): string {
		const object_expression = this._expression_aliases.unwrapped(object);
		if (!this._expression_adapters.shape.is_identifier(object_expression)) {
			return "";
		}
		for (const scope of scopes) {
			const lookup = this.property_from_scope(scope, object_expression.text, property_name);
			if (lookup.kind() === "found") {
				return lookup.visit(
					() => "",
					(value) => value,
					() => "",
				);
			}
		}
		return "";
	}

	/** Responsibilities: _scoped object property resolution_. **/
	private property_from_scope(
		property_scope: ts.Node,
		object_name: string,
		property_name: string,
	): ObjectLookupContract<string> {
		const state = this.collect_scope_state(property_scope);
		const source = state.objects.get(object_name);
		if (source === undefined) {
			return new MissingObjectLookup<string>(property_scope);
		}
		const value_resolver = new TypeScriptStaticObjectValues(
			state.values,
			state.objects,
			this._expression_names,
			this._expression_aliases,
			this._expression_adapters.shape,
		);
		return new FoundObjectLookup(value_resolver.property_value(source, property_name));
	}

	/** Responsibilities: _scope value aggregation_. **/
	private append_scope_values(values_scope: ts.Node, values: Map<string, string>): void {
		const state = this.collect_scope_state(values_scope);
		for (const [name, value] of state.values) {
			values.set(name, value);
		}
	}

	/** Responsibilities: _visible static key values_. **/
	private visible_values(value_scope_reference: ts.Node): ReadonlyMap<string, string> {
		const values = new Map<string, string>();
		let scope = value_scope_reference;
		while (scope.kind !== ts.SyntaxKind.SourceFile) {
			if (
				this._callable_declarations.function_like(scope).visit(
					() => true,
					() => false,
				)
			) {
				this.append_scope_values(scope, values);
			}
			scope = scope.parent;
		}
		this.append_scope_values(scope, values);
		return values;
	}

	/** Responsibilities: _visible lexical scope chain_. **/
	private visible_scopes(lexical_scope_reference: ts.Node): ts.Node[] {
		const scopes: ts.Node[] = [];
		let scope = lexical_scope_reference;
		while (scope.kind !== ts.SyntaxKind.SourceFile) {
			if (
				this._callable_declarations.function_like(scope).visit(
					() => true,
					() => false,
				)
			) {
				scopes.push(scope);
			}
			scope = scope.parent;
		}
		scopes.push(scope);
		return scopes;
	}

	/** Responsibilities: _static key alias composition_. **/
	public constructor(options: TypeScriptStaticKeyAliasesOptions) {
		this._declaration_index = options.declaration_index;
		this._expression_names = options.expression_names;
		this._expression_aliases = options.expression_aliases;
		this._static_expression_values = options.static_expression_values;
		this._object_literals = options.object_literals;
		this._expression_adapters = options.expression_adapters;
		this._callable_declarations = options.expression_adapters.typescript.callable_declaration;
	}

	/** Responsibilities: _static key alias resolution_. **/
	public value(expression: ts.Expression, lookup_location: ts.Node): string {
		const current = this._expression_aliases.unwrapped(expression);
		if (!this._expression_adapters.shape.is_identifier(current)) {
			return "";
		}
		const value = this.visible_values(lookup_location).get(current.text);
		if (value === undefined) {
			return "";
		}
		return value;
	}

	/** Responsibilities: _static object property resolution_. **/
	public object_property(expression: ts.Expression, lookup_location: ts.Node): string {
		const current = this._expression_aliases.unwrapped(expression);
		const scopes = this.visible_scopes(lookup_location);
		if (this._expression_adapters.shape.is_property_access(current)) {
			return this.object_property_value(current.expression, current.name.text, scopes);
		}
		if (!this._expression_adapters.shape.is_element_access(current) || current.argumentExpression === undefined) {
			return "";
		}
		const property_name = this.value(current.argumentExpression, lookup_location);
		return this.object_property_value(current.expression, property_name, scopes);
	}
}
