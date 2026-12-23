import type { ProcessObjectLookupContract } from "src/parser/analysis/module-resolution/protocols";
import type { TypeScriptSourceBindingPropertiesContract } from "src/parser/analysis/module-resolution/protocols";
import { FoundObjectLookup } from "src/parser/found_object_lookup";
import type { ObjectLookupContract } from "src/parser/types";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	AccessPropertyQuery,
	ArrayElementQuery,
	IdentifierPropertyQuery,
	IndexedPropertyQuery,
	ObjectLiteralPropertyQuery,
	ObjectPropertyQuery,
} from "src/type_script_create_require_import_collector_types";
import type ts from "typescript";

/** Responsibilities: _object property aliases_, _array element aliases_. **/
export class TypeScriptSourceBindingProperties implements TypeScriptSourceBindingPropertiesContract {
	private readonly _objects: ProcessObjectLookupContract;
	private readonly _missing_lookup: ObjectLookupContract;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;

	/** Responsibilities: _transparent expression normalization_. **/
	private unwrap_expression(candidate: ts.Expression): ts.Expression {
		if (this._expressions.wrappers.is_parenthesized_expression(candidate)) {
			return this.unwrap_expression(candidate.expression);
		}
		if (this._expressions.wrappers.is_as_expression(candidate)) {
			return this.unwrap_expression(candidate.expression);
		}
		if (this._expressions.wrappers.is_satisfies_expression(candidate)) {
			return this.unwrap_expression(candidate.expression);
		}
		if (this._expressions.wrappers.is_non_null(candidate)) {
			return this.unwrap_expression(candidate.expression);
		}
		return candidate;
	}
	/** Responsibilities: _numeric element indexes_. **/
	private numeric_index(key_expression: ts.Expression): number {
		if (!this._expressions.literals.is_numeric_literal(key_expression)) {
			return -1;
		}
		return Number(key_expression.text);
	}

	/** Responsibilities: _array element resolution_. **/
	private array_element(query: ArrayElementQuery): ObjectLookupContract {
		if (query.index < 0) {
			return this._missing_lookup;
		}
		const initializer = this._objects.variable_initializer({ name: query.expression.getText(), location: query.call });
		if (initializer.kind() !== "found") {
			return this._missing_lookup;
		}
		return initializer.flat_map((expression) => this.array_initializer_element(expression, query.index));
	}

	/** Responsibilities: _array initializer element lookup_. **/
	private array_initializer_element(initializer_expression: ts.Expression, index: number): ObjectLookupContract {
		if (!this._expressions.shape.is_array_literal(initializer_expression)) {
			return this._missing_lookup;
		}
		const element = initializer_expression.elements[index];
		if (element === undefined) {
			return this._missing_lookup;
		}
		return new FoundObjectLookup(element);
	}

	/** Responsibilities: _recursive property alias dispatch_. **/
	private object_property(query: ObjectPropertyQuery): ObjectLookupContract {
		if (this._expressions.shape.is_identifier(query.expression)) {
			return this.identifier_property({ ...query, expression: query.expression });
		}
		if (this._expressions.shape.is_property_access(query.expression)) {
			return this.access_property({ ...query, expression: query.expression });
		}
		if (this._expressions.shape.is_element_access(query.expression)) {
			return this.indexed_property({ ...query, expression: query.expression });
		}
		if (this._expressions.shape.is_object_literal(query.expression)) {
			return this.object_literal_property({ expression: query.expression, property_name: query.property_name });
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _named property lookup_. **/
	private assignment_property_lookup(property: ts.PropertyAssignment, property_name: string): ObjectLookupContract {
		const identifier_name = this._expressions.shape.is_identifier(property.name);
		const string_name = this._expressions.literals.is_string_literal(property.name);
		if (!identifier_name && !string_name) {
			return this._missing_lookup;
		}
		if (property.name.text === property_name) {
			return new FoundObjectLookup(property.initializer);
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _object literal property lookup_. **/
	private object_property_lookup(property: ts.ObjectLiteralElementLike, property_name: string): ObjectLookupContract {
		if (this._expressions.shape.is_shorthand_assignment(property)) {
			if (property.name.text === property_name) {
				return new FoundObjectLookup(property.name);
			}
			return this._missing_lookup;
		}
		if (this._expressions.shape.is_property_assignment(property)) {
			return this.assignment_property_lookup(property, property_name);
		}
		return this._missing_lookup;
	}

	/** Responsibilities: _object property lookup initialization_. **/
	public constructor(
		objects: ProcessObjectLookupContract,
		missing_lookup: ObjectLookupContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._objects = objects;
		this._missing_lookup = missing_lookup;
		this._expressions = ast_adapters.expressions;
	}

	/** Responsibilities: _identifier property aliases_. **/
	public identifier_property(query: IdentifierPropertyQuery): ObjectLookupContract {
		if (query.visited.has(query.expression.text)) {
			return this._missing_lookup;
		}
		const initializer = this._objects.variable_initializer({ name: query.expression.text, location: query.call });
		if (initializer.kind() !== "found") {
			return this._missing_lookup;
		}
		const visited = new Set(query.visited);
		visited.add(query.expression.text);
		return initializer
			.map((expression) => this.unwrap_expression(expression))
			.flat_map((expression) => this.object_property({ ...query, expression, visited }));
	}

	/** Responsibilities: _property access aliases_. **/
	public access_property(query: AccessPropertyQuery): ObjectLookupContract {
		const parent = this.object_property({
			...query,
			expression: query.expression.expression,
			property_name: query.expression.name.text,
		});
		if (parent.kind() !== "found") {
			return parent;
		}
		return parent.flat_map((expression) => this.object_property({ ...query, expression }));
	}

	/** Responsibilities: _indexed property aliases_. **/
	public indexed_property(query: IndexedPropertyQuery): ObjectLookupContract {
		const key_expression = query.expression.argumentExpression;
		if (key_expression === undefined) {
			return this._missing_lookup;
		}
		const parent = this.object_property({
			...query,
			expression: query.expression.expression,
			property_name: key_expression.getText(),
		});
		if (parent.kind() === "found") {
			return parent.flat_map((expression) => this.object_property({ ...query, expression }));
		}
		return this.array_element({
			expression: query.expression.expression,
			index: this.numeric_index(key_expression),
			call: query.call,
		});
	}

	/** Responsibilities: _object literal properties_. **/
	public object_literal_property(query: ObjectLiteralPropertyQuery): ObjectLookupContract {
		for (const property of query.expression.properties) {
			const value = this.object_property_lookup(property, query.property_name);
			if (value.kind() === "found") {
				return value;
			}
		}
		return this._missing_lookup;
	}
}
