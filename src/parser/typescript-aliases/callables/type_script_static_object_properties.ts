import type { TypeScriptStaticObjectSourcesContract, TypeScriptStaticObjectValuesContract } from "src/parser/types";
import { TypeScriptStaticObjectSources } from "src/parser/typescript-aliases/callables/static-expression/type_script_static_object_sources";
import type {
	ResolvedStaticBindingQuery,
	StaticArrayBindingElementQuery,
	StaticArrayBindingSourceQuery,
	StaticArrayPropertiesQuery,
	StaticNamedObjectPropertyQuery,
	StaticNestedObjectPropertyQuery,
	StaticObjectBindingContext,
	StaticObjectBindingQuery,
	StaticObjectBindingSourceQuery,
	StaticObjectPropertiesQuery,
} from "src/parser/typescript-aliases/protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type {
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptStaticObjectPropertiesOptions } from "src/parser/typescript-aliases/callables/types";
import ts from "typescript";

/** Responsibilities: _object property binding_, _nested destructuring resolution_. **/
export class TypeScriptStaticObjectProperties {
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _source_expressions: TypeScriptStaticObjectSourcesContract;
	private readonly _value_resolver: TypeScriptStaticObjectValuesContract;
	private readonly _context: StaticObjectBindingContext;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _array binding value collection_. **/
	private append_array_elements(query: StaticArrayPropertiesQuery): boolean {
		let changed = false;
		for (const [index, element] of query.binding.elements.entries()) {
			const value = query.initializer.elements[index];
			if (value === undefined) {
				continue;
			}
			if (element.kind !== ts.SyntaxKind.BindingElement) {
				continue;
			}
			if (this.append_array_element({ element, value })) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _array binding element resolution_. **/
	private append_array_element(query: StaticArrayBindingElementQuery): boolean {
		if (query.element.name.kind !== ts.SyntaxKind.Identifier) {
			return this.append_binding({ binding: query.element.name, initializer: query.value });
		}
		if (this._value_resolver.append_object(query.element.name.text, query.value)) {
			return true;
		}
		const value = this._expression_aliases.unwrapped(query.value);
		return this._value_resolver.append_value(query.element.name.text, value);
	}

	/** Responsibilities: _named object property binding_. **/
	private append_named_property(query: StaticNamedObjectPropertyQuery): boolean {
		return this._value_resolver.append_property_value(
			query.initializer,
			query.source_name,
			new Set<ts.ObjectLiteralExpression>(),
			(current) => {
				const value = this._expression_aliases.unwrapped(current);
				return this._value_resolver.append_value(query.target_name, value);
			},
		);
	}

	/** Responsibilities: _nested object property binding_. **/
	private append_nested_property(query: StaticNestedObjectPropertyQuery): boolean {
		const target = query.target;
		const visited = new Set<ts.ObjectLiteralExpression>();
		return this._value_resolver.append_property_value(query.initializer, query.source_name, visited, (current) =>
			this.append_binding({ binding: target, initializer: current }),
		);
	}

	/** Responsibilities: _object binding source resolution_. **/
	private append_object_binding(query: StaticObjectBindingSourceQuery): boolean {
		if (this._expression_shape.is_object_literal(query.current)) {
			return this.append_properties({ binding: query.binding, initializer: query.current });
		}
		if (!this._expression_shape.is_identifier(query.current)) {
			return false;
		}
		const object = this._context.objects.get(query.current.text);
		return object !== undefined && this.append_properties({ binding: query.binding, initializer: object });
	}

	/** Responsibilities: _array binding source resolution_. **/
	private append_array_binding(query: StaticArrayBindingSourceQuery): boolean {
		if (!this._expression_shape.is_array_literal(query.current)) {
			return false;
		}
		return this.append_array_elements({ binding: query.binding, initializer: query.current });
	}

	/** Responsibilities: _binding source resolution_. **/
	private append_resolved_binding(query: ResolvedStaticBindingQuery): boolean {
		if (query.binding.kind === ts.SyntaxKind.Identifier) {
			return this._value_resolver.append_object(query.binding.text, query.current);
		}
		if (query.binding.kind === ts.SyntaxKind.ObjectBindingPattern) {
			return this.append_object_binding({ binding: query.binding, current: query.current });
		}
		if (query.binding.kind === ts.SyntaxKind.ArrayBindingPattern) {
			return this.append_array_binding({ binding: query.binding, current: query.current });
		}
		return false;
	}

	/** Responsibilities: _object property source-name resolution_. **/
	private property_source_name(element: ts.BindingElement): string {
		if (element.propertyName !== undefined) {
			return this._value_resolver.property_name(element.propertyName);
		}
		return this._value_resolver.property_name(element.name);
	}

	/** Responsibilities: _object property binding dispatch_. **/
	private append_property(element: ts.BindingElement, initializer: ts.ObjectLiteralExpression): boolean {
		if (element.name.kind === ts.SyntaxKind.Identifier) {
			if (element.dotDotDotToken) {
				return this._value_resolver.append_object(element.name.text, initializer);
			}
			return this.append_named_property({
				initializer,
				source_name: this.property_source_name(element),
				target_name: element.name.text,
			});
		}
		if (element.propertyName === undefined) {
			return false;
		}
		return this.append_nested_property({
			initializer,
			source_name: this._value_resolver.property_name(element.propertyName),
			target: element.name,
		});
	}

	/** Responsibilities: _object binding resolution initialization_. **/
	public constructor(options: TypeScriptStaticObjectPropertiesOptions) {
		this._expression_aliases = options.expression_aliases;
		this._value_resolver = options.value_resolver;
		this._context = options.context;
		this._expression_shape = options.expression_adapters.shape;
		this._source_expressions = new TypeScriptStaticObjectSources(
			{
				arguments_source: options.context.arguments_source,
				declaration_index: options.context.declaration_index,
				expression_names: options.expression_names,
				expression_aliases: options.expression_aliases,
				static_values: options.static_values,
				object_literals: options.object_literals,
				expression_adapters: options.expression_adapters,
			},
		);
	}

	/** Responsibilities: _object property binding collection_. **/
	public append_properties(query: StaticObjectPropertiesQuery): boolean {
		let changed = false;
		for (const element of query.binding.elements) {
			if (this.append_property(element, query.initializer)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _nested binding source resolution_. **/
	public append_binding(query: StaticObjectBindingQuery): boolean {
		const current = this._expression_aliases.unwrapped(query.initializer);
		const found_source = this._source_expressions.append_binding(current, (expression) =>
			this.append_binding({ binding: query.binding, initializer: expression }),
		);
		if (found_source) {
			return true;
		}
		return this.append_resolved_binding({ binding: query.binding, current });
	}
}
