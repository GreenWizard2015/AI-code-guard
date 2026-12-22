import type { TypeScriptFactoryObjectPropertyLookupContract } from "src/typescript_runtime_protocols";
import type {
	TypeScriptFactoryAstAdapterDependencies,
	TypeScriptFactoryObjectPropertyLookupOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _factory property source_, _factory callable expression resolution_. **/
export class TypeScriptFactoryObjectPropertyLookup implements TypeScriptFactoryObjectPropertyLookupContract {
	private readonly _initializer: ts.ObjectLiteralExpression;
	private readonly _property_name: string;
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _collected_expressions: Map<string, ts.FunctionLikeDeclarationBase>;
	private readonly _ast_adapters: TypeScriptFactoryAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _direct property source_. **/
	private direct_source(property: ts.ObjectLiteralElementLike): string {
		if (property.name === undefined) {
			return "";
		}
		const name = this._expression_names.static_property_name(property.name);
		if (name !== this._property_name) {
			return "";
		}
		if (this._expression_shape.is_shorthand_assignment(property)) {
			return property.name.text;
		}
		if (!this._expression_shape.is_property_assignment(property)) {
			return "";
		}
		if (this._expression_shape.is_identifier(property.initializer)) {
			return property.initializer.text;
		}
		return "";
	}

	/** Responsibilities: _factory callable expression recording_. **/
	private append_callable(callable_initializer: ts.Expression): void {
		const unwrapped_expression = this._expression_names.unwrap_transparent_expression(callable_initializer);
		let callable: ts.FunctionLikeDeclarationBase | undefined;
		if (this._callable_declarations.is_arrow_function(unwrapped_expression)) {
			callable = unwrapped_expression;
		} else if (this._callable_declarations.is_function_expression(unwrapped_expression)) {
			callable = unwrapped_expression;
		}
		if (callable !== undefined) {
			this._collected_expressions.set(this._property_name, callable);
		}
	}

	/** Responsibilities: _direct factory expression_. **/
	private direct_expression(property: ts.ObjectLiteralElementLike): void {
		if (property.name === undefined) {
			return;
		}
		if (!this._expression_shape.is_property_assignment(property)) {
			return;
		}
		const name = this._expression_names.static_property_name(property.name);
		if (name === this._property_name) {
			this.append_callable(property.initializer);
		}
	}

	/** Responsibilities: _spread property source_. **/
	private spread_source(source: ts.ObjectLiteralExpression): string {
		const nested_lookup = new TypeScriptFactoryObjectPropertyLookup({
			initializer: source,
			property_name: this._property_name,
			object_sources: this._object_sources,
			expression_names: this._expression_names,
			collected_expressions: new Map<string, ts.FunctionLikeDeclarationBase>(),
			ast_adapters: this._ast_adapters,
		});
		return nested_lookup.source();
	}

	/** Responsibilities: _spread source object resolution_. **/
	private spread_object_source(spread_value: ts.Expression): string {
		const source = this._expression_names.unwrap_transparent_expression(spread_value);
		if (this._expression_shape.is_identifier(source)) {
			const object_source = this._object_sources.get(source.text);
			if (object_source === undefined) {
				return "";
			}
			return this.spread_source(object_source);
		}
		if (!this._expression_shape.is_object_literal(source)) {
			return "";
		}
		return this.spread_source(source);
	}

	/** Responsibilities: _factory expression spread collection_. **/
	private spread_expressions(spread: ts.SpreadAssignment): void {
		const source = this._expression_names.unwrap_transparent_expression(spread.expression);
		if (this._expression_shape.is_identifier(source)) {
			const object_source = this._object_sources.get(source.text);
			if (object_source === undefined) {
				return;
			}
			this.append_lookup(object_source);
			return;
		}
		if (this._expression_shape.is_object_literal(source)) {
			this.append_lookup(source);
		}
	}

	/** Responsibilities: _nested factory expression resolution_. **/
	private append_lookup(initializer: ts.ObjectLiteralExpression): void {
		const nested_lookup = new TypeScriptFactoryObjectPropertyLookup({
			initializer,
			property_name: this._property_name,
			object_sources: this._object_sources,
			expression_names: this._expression_names,
			collected_expressions: this._collected_expressions,
			ast_adapters: this._ast_adapters,
		});
		nested_lookup.append_expressions();
	}

	/** Responsibilities: _factory expression collection_. **/
	private append_expressions(): void {
		for (let index = this._initializer.properties.length - 1; index >= 0; index -= 1) {
			if (this._collected_expressions.has(this._property_name)) {
				return;
			}
			const property = this._initializer.properties[index];
			if (property === undefined) {
				continue;
			}
			if (this._expression_shape.is_spread_assignment(property)) {
				this.spread_expressions(property);
				continue;
			}
			this.direct_expression(property);
		}
	}

	/** Responsibilities: _factory object property context_. **/
	public constructor(
		options: TypeScriptFactoryObjectPropertyLookupOptions,
	) {
		this._initializer = options.initializer;
		this._property_name = options.property_name;
		this._object_sources = options.object_sources;
		this._expression_names = options.expression_names;
		this._collected_expressions = options.collected_expressions;
		this._ast_adapters = options.ast_adapters;
		this._expression_shape = options.ast_adapters.expressions.shape;
		this._callable_declarations = options.ast_adapters.declarations.callables;
	}

	/** Responsibilities: _factory property callable collection_. **/
	public expressions(): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		this.append_expressions();
		return this._collected_expressions;
	}

	/** Responsibilities: _factory property source_. **/
	public source(): string {
		for (let index = this._initializer.properties.length - 1; index >= 0; index -= 1) {
			const property = this._initializer.properties[index];
			if (property === undefined) {
				continue;
			}
			let source = "";
			if (this._expression_shape.is_spread_assignment(property)) {
				source = this.spread_object_source(property.expression);
			} else {
				source = this.direct_source(property);
			}
			if (source !== "") {
				return source;
			}
		}
		return "";
	}
}
