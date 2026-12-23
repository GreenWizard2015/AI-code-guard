import type {
	TypeScriptFactoryNestedObjectExpressionWalkContract,
	TypeScriptFactoryNestedObjectExpressionWalkOptions,
} from "src/contracts/protocols/lint_runtime_protocols";
import type {
	DirectPropertySourceRequest,
	NestedPropertyContext,
	NestedObjectPropertyRequest,
	SpreadPropertyContext,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundObjectExpressionSource } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingObjectExpressionSource } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptFactoryArrayAliasesContract,
	TypeScriptFactoryObjectPropertiesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _one binding traversal_, _factory expression ownership_. **/
export class TypeScriptFactoryNestedObjectExpressionWalk
	implements TypeScriptFactoryNestedObjectExpressionWalkContract
{
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _initializer: ts.ObjectLiteralExpression;
	private readonly _binding: ts.ObjectBindingPattern;
	private readonly _name: string;
	private readonly _collected_expressions: Map<string, ts.FunctionLikeDeclarationBase>;
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _properties: TypeScriptFactoryObjectPropertiesContract;
	private readonly _array_aliases: TypeScriptFactoryArrayAliasesContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested binding source traversal_. **/
	private append_nested_source(source: ts.ObjectLiteralExpression, binding: ts.ObjectBindingPattern): void {
		const options: TypeScriptFactoryNestedObjectExpressionWalkOptions = {
			initializer: source,
			binding,
			name: this._name,
			expressions: this._collected_expressions,
			object_sources: this._object_sources,
			properties: this._properties,
			array_aliases: this._array_aliases,
			ast_adapters: this._ast_adapters,
		};
		const walk = new TypeScriptFactoryNestedObjectExpressionWalk(options, this._expression_names);
		walk.append();
	}

	/** Responsibilities: _nested object value resolution_. **/
	private append_nested_value(value: ts.Expression, binding: ts.ObjectBindingPattern): void {
		const source = this._expression_names.unwrap_transparent_expression(value);
		const object_source = this._typescript.expression_shape.object_literal_expression(source).visit(
			(object_literal) => {
				this.append_nested_source(object_literal, binding);
				return true;
			},
			() => false,
		);
		if (object_source) {
			return;
		}
		this._typescript.syntax.identifier(source).visit(
			(identifier) => {
				const aliased_source = this._object_sources.get(identifier.text);
				if (aliased_source !== undefined) {
					this.append_nested_source(aliased_source, binding);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _spread object source resolution_. **/
	private spread_object_source(spread: ts.SpreadAssignment): ProcessAnalysisResultContract<ts.ObjectLiteralExpression> {
		let source = this._expression_names.unwrap_transparent_expression(spread.expression);
		const aliased_source = this._typescript.syntax.identifier(source).visit(
			(identifier) => this._object_sources.get(identifier.text),
			() => undefined,
		);
		if (aliased_source !== undefined) {
			source = aliased_source;
		}
		return this._typescript.expression_shape.object_literal_expression(source).visit(
			(object_literal) => new FoundObjectExpressionSource(object_literal),
			() => new MissingObjectExpressionSource(),
		);
	}

	/** Responsibilities: _spread property match_. **/
	private property_assignment(
		query: DirectPropertySourceRequest,
	): ProcessAnalysisResultContract<ts.PropertyAssignment> {
		const has_matching_key = this._properties.property_key(query.property) === query.property_name;
		if (!has_matching_key) {
			return new MissingObjectExpressionSource();
		}
		return this._typescript.expression_shape.property_assignment(query.property).visit(
			(assignment) => new FoundObjectExpressionSource(assignment),
			() => new MissingObjectExpressionSource(),
		);
	}

	/** Responsibilities: _spread property traversal_. **/
	private append_spread_properties(source: ts.ObjectLiteralExpression, context: SpreadPropertyContext): void {
		for (const property of source.properties) {
			this.property_assignment({ property, property_name: context.property_name }).visit(
				() => undefined,
				(assignment) => this.append_nested_value(assignment.initializer, context.spread_binding),
			);
		}
	}

	/** Responsibilities: _spread property resolution_. **/
	private append_spread_assignment(spread: ts.SpreadAssignment, context: SpreadPropertyContext): void {
		this.spread_object_source(spread).visit(
			() => undefined,
			(source) => this.append_spread_properties(source, context),
		);
	}

	/** Responsibilities: _array binding expression collection_. **/
	private append_array_binding(array_element: ts.BindingElement): void {
		this._typescript.declaration_structure.array_binding_pattern(array_element.name).visit(
			(pattern) => {
				const property_name = this._expression_names.static_binding_name(array_element);
				for (const property of this._initializer.properties) {
					const matches_property_name = this._properties.property_key(property) === property_name;
					if (matches_property_name) {
						this._typescript.expression_shape.property_assignment(property).visit(
							(assignment) => {
								const source = this._expression_names.unwrap_transparent_expression(assignment.initializer);
								for (const expression of this._array_aliases
									.alias(this._name)
									.nested_expressions(pattern, source)
									.values()) {
									this._collected_expressions.set(this._name, expression);
								}
							},
							() => undefined,
						);
					}
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _object binding expression collection_. **/
	private append_object_element(element: ts.BindingElement): void {
		this._typescript.declaration_structure.object_binding_pattern(element.name).visit(
			(object_binding) => {
				const property_context: NestedPropertyContext = {
					property_name: this._expression_names.static_binding_name(element),
					object_binding,
				};
				for (let index = this._initializer.properties.length - 1; index >= 0; index -= 1) {
					const property = this._initializer.properties[index];
					if (
						property !== undefined &&
						this.append_object_property({ property, context: property_context })
					) {
						return;
					}
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _object property value collection_. **/
	private append_object_property(request: NestedObjectPropertyRequest): boolean {
		if (this.append_spread_property(request)) {
			return false;
		}
		if (this._properties.property_key(request.property) !== request.context.property_name) {
			return false;
		}
		this._typescript.expression_shape.property_assignment(request.property).visit(
			(assignment) => this.append_nested_value(assignment.initializer, request.context.object_binding),
			() => undefined,
		);
		return true;
	}

	/** Responsibilities: _spread property collection_. **/
	private append_spread_property(request: NestedObjectPropertyRequest): boolean {
		return this._typescript.expression_shape.spread_assignment(request.property).visit(
			(spread_assignment) => {
				this.append_spread_assignment(spread_assignment, {
					property_name: request.context.property_name,
					spread_binding: request.context.object_binding,
				});
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _binding element expression collection_. **/
	private append_element(element: ts.BindingElement): void {
		this._typescript.syntax.identifier(element.name).visit(
			(identifier) => {
				if (identifier.text !== this._name) {
					return;
				}
				const property_name = this._expression_names.static_binding_name(element);
				const property_context = this._properties.property_context(this._initializer, property_name);
				for (const expression of property_context.expressions().values()) {
					this._collected_expressions.set(this._name, expression);
				}
			},
			() =>
				this._typescript.declaration_structure.array_binding_pattern(element.name).visit(
					() => this.append_array_binding(element),
					() => this.append_object_element(element),
				),
		);
	}

	/** Responsibilities: _binding traversal initialization_. **/
	public constructor(
		options: TypeScriptFactoryNestedObjectExpressionWalkOptions,
		expression_names: ExpressionNamesContract,
	) {
		this._expression_names = expression_names;
		this._initializer = options.initializer;
		this._binding = options.binding;
		this._name = options.name;
		this._collected_expressions = options.expressions;
		this._object_sources = options.object_sources;
		this._properties = options.properties;
		this._array_aliases = options.array_aliases;
		this._ast_adapters = options.ast_adapters;
		this._typescript = options.ast_adapters.typescript;
	}

	/** Responsibilities: _expression results_. **/
	public expressions(): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		this.append();
		return this._collected_expressions;
	}

	/** Responsibilities: _binding expression collection_. **/
	public append(): void {
		for (const element of this._binding.elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append_element(binding_element),
				() => undefined,
			);
		}
	}
}
