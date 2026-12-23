import type { TypeScriptInstanceBinding } from "src/model/protocols";
import type { CallableStaticObjectBranchAppender, CallableStaticObjectValueAppender } from "src/runtime_types";
import type { AstVisibility } from "src/types";
import type ts from "typescript";

export type CallableLineOf = (position: number) => number;

export type CallReferenceOptions = {
	readonly current_owner: string;
	readonly is_bound: boolean;
	readonly is_call: boolean;
};

/** Responsibilities: _call reference collection_. **/
export interface TypeScriptCallReferenceExpressionAppenderContract {
	supported_reference(reference_expression: ts.Node): boolean;
	append_expression_reference(expression: ts.Expression, options: CallReferenceOptions): void;
}

/** Responsibilities: _nested reference traversal_. **/
export interface TypeScriptCallReferenceNestedTraversalContract {
	append_nested_values(container: ts.Node, nested_owner: string): void;
	append_new_node(construction: ts.NewExpression, construction_owner: string): void;
	append_call_target(invocation: ts.CallExpression, invocation_owner: string): void;
}
export type NamedSymbolOptions = {
	is_module_constant: boolean;
	is_module_variable: boolean;
	visibility: AstVisibility;
	is_module_function: boolean;
};
export type ModuleSymbolFlags = {
	is_module_constant: boolean;
	is_module_variable: boolean;
};
export type TypeMember = { name: string; type: string };
export type SourceAliasNameSet = Set<string>;
export type SourceAliasLookupCache = WeakMap<ts.SourceFile, SourceAliasNameSet>;

export type ObjectLookupKind = "found" | "missing" | "uninitialized";

export type CallableObjectLookupMissing<Result> = (context: ts.Node) => Result;
export type CallableObjectLookupFound<Value, Result> = (value: Value) => Result;
export type CallableObjectLookupUninitialized<Result> = (declaration: ts.VariableDeclaration) => Result;

export type CallableObjectLookupMap<Value, Next> = (value: Value) => Next;
export type CallableObjectLookupFlatMap<Value, Next> = (value: Value) => ObjectLookupContract<Next>;

/** Responsibilities: _object lookup state_, _expression retrieval_. **/
export interface ObjectLookupContract<Value = ts.Expression> {
	kind(): ObjectLookupKind;
	visit<Result>(
		missing: CallableObjectLookupMissing<Result>,
		found: CallableObjectLookupFound<Value, Result>,
		uninitialized: CallableObjectLookupUninitialized<Result>,
	): Result;
	map<Next>(transform: CallableObjectLookupMap<Value, Next>): ObjectLookupContract<Next>;
	flat_map<Next>(transform: CallableObjectLookupFlatMap<Value, Next>): ObjectLookupContract<Next>;
}

/** Responsibilities: _instance binding records by name_. **/
export type TypeScriptInstanceBindingsByName = Map<string, TypeScriptInstanceBinding[]>;

/** Responsibilities: _static expression value query_. **/
export type TypeScriptExpressionValueQuery = {
	readonly expression: ts.Expression;
};

/** Responsibilities: _object property owner lookup_. **/
export type ObjectPropertyOwnerLookup = {
	readonly variable_owner: ts.VariableDeclaration;
	readonly property_name: string;
	readonly values: readonly ts.Expression[];
};

/** Responsibilities: _object property expansion_, _property access_. **/
export interface StaticObjectPropertyExpansionContract {
	found(): boolean;
	properties(): readonly ts.ObjectLiteralElementLike[];
	append_to(target: ts.ObjectLiteralElementLike[]): void;
	merge(other: StaticObjectPropertyExpansionContract): StaticObjectPropertyExpansionContract;
}

/** Responsibilities: _static object source resolution_. **/
export interface TypeScriptStaticObjectSourcesContract {
	append_properties(properties: ts.ObjectLiteralElementLike[], initializer: ts.Expression): boolean;
	append_binding(initializer: ts.Expression, append_branch: CallableStaticObjectBranchAppender): boolean;
	append_source(objects: Map<string, ts.ObjectLiteralExpression>, name: string, initializer: ts.Expression): boolean;
}

/** Responsibilities: _object assignment classification_. **/
export interface TypeScriptStaticObjectAssignmentClassifierContract {
	object_assign_call(expression: ts.CallExpression): boolean;
}

/** Responsibilities: _static object value resolution_. **/
export interface TypeScriptStaticObjectValuesContract {
	property_name(node: ts.Node): string;
	append_property_value(
		initializer: ts.ObjectLiteralExpression,
		source_name: string,
		seen: Set<ts.ObjectLiteralExpression>,
		append_value: CallableStaticObjectValueAppender,
	): boolean;
	append_value(name: string, current: ts.Expression): boolean;
	append_object(name: string, current: ts.Expression): boolean;
	property_value(object: ts.ObjectLiteralExpression, source_name: string): string;
}

/** Responsibilities: _static object property search_. **/
export type TypeScriptStaticObjectPropertySearchOptions = {
	readonly value_resolver: TypeScriptStaticObjectValuesContract;
	readonly objects: Map<string, ts.ObjectLiteralExpression>;
	readonly source_name: string;
	readonly seen: Set<ts.ObjectLiteralExpression>;
	readonly append_value: CallableStaticObjectValueAppender;
};
