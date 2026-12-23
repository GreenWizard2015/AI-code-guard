import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryArraySourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type {
	BindingSourceContext,
	BindingValueContext,
	ObjectBindingContext,
	ObjectPropertyContext,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _factory binding traversal_, _factory expression indexing_. **/
export class TypeScriptFactoryArrayBindingTraversal {
	private readonly _name: string;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _sources: TypeScriptFactoryArraySourcesContract;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _expressions: Map<string, ts.FunctionLikeDeclarationBase>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _array binding value traversal_. **/
	private append_array_values(elements: readonly ts.ArrayBindingElement[], values: readonly ts.Expression[]): void {
		for (let index = 0; index < elements.length; index += 1) {
			const element = elements[index];
			const value = values[index];
			if (element === undefined) {
				continue;
			}
			if (value === undefined) {
				continue;
			}
			this.append_expression(element, value);
		}
	}

	/** Responsibilities: _array binding source traversal_. **/
	private append_array_binding(element: ts.Node, array_value: ts.Expression): boolean {
		const append = (binding: ts.ArrayBindingPattern): boolean => {
			this._typescript.expression_construction.array_literal_expression(array_value).visit(
				(array_literal) => this.append_array_values(binding.elements, this._sources.elements(array_literal)),
				() => undefined,
			);
			return true;
		};
		return this._typescript.declaration_structure.array_binding_pattern(element).visit(append, () =>
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) =>
					this._typescript.declaration_structure.array_binding_pattern(binding_element.name).visit(append, () => false),
				() => false,
			),
		);
	}

	/** Responsibilities: _object binding source traversal_. **/
	private append_object_binding(context: BindingValueContext): void {
		this._typescript.declaration_structure.object_binding_pattern(context.element.name).visit(
			(binding) =>
				this._object_sources.append(context.value, (initializer) => this.append_object_elements(initializer, binding)),
			() => undefined,
		);
	}

	/** Responsibilities: _object binding elements_. **/
	private append_object_elements(initializer: ts.ObjectLiteralExpression, binding: ts.ObjectBindingPattern): void {
		for (const element of binding.elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append_object_element({ initializer, element: binding_element }),
				() => undefined,
			);
		}
	}

	/** Responsibilities: _object property binding_. **/
	private append_object_property(context: ObjectPropertyContext, property: ts.ObjectLiteralElementLike): boolean {
		if (property.name === undefined) {
			return false;
		}
		if (this._expression_names.static_property_name(property.name) !== context.property_name) {
			return false;
		}
		this._typescript.expression_shape.property_assignment(property).visit(
			(assignment) => {
				const source = this._expression_names.unwrap_transparent_expression(assignment.initializer);
				this.append_binding_source(context.element.name, source);
			},
			() => undefined,
		);
		return true;
	}

	/** Responsibilities: _object binding element_. **/
	private append_object_element(context: ObjectBindingContext): void {
		const property_context: ObjectPropertyContext = {
			property_name: this._expression_names.static_binding_name(context.element),
			element: context.element,
		};
		for (let index = context.initializer.properties.length - 1; index >= 0; index -= 1) {
			const property = context.initializer.properties[index];
			if (property === undefined) {
				continue;
			}
			if (this.append_object_property(property_context, property)) {
				return;
			}
		}
	}

	/** Responsibilities: _nested binding source expansion_. **/
	private append_binding_source(binding_name: ts.BindingName, binding_source: ts.Expression): void {
		this._typescript.syntax.identifier(binding_name).visit(
			(identifier) => this.append_named_binding(identifier, binding_source),
			() => {
				this._typescript.declaration_structure.array_binding_pattern(binding_name).visit(
					(pattern) => this.append_nested_array(pattern, binding_source),
					() =>
						this._typescript.declaration_structure.object_binding_pattern(binding_name).visit(
							(pattern) =>
								this._object_sources.append(binding_source, (initializer) =>
									this.append_object_elements(initializer, pattern),
								),
							() => undefined,
						),
				);
			},
		);
	}

	/** Responsibilities: _named factory binding registration_. **/
	private append_named_binding(binding_name: ts.Identifier, binding_value: ts.Expression): void {
		if (binding_name.text !== this._name) {
			return;
		}
		const arrow = this._typescript.expression_construction.arrow_function(binding_value).visit(
			(expression) => {
				this._expressions.set(this._name, expression);
				return true;
			},
			() => false,
		);
		if (arrow) {
			return;
		}
		this._typescript.callable_declaration.function_expression(binding_value).visit(
			(expression) => this._expressions.set(this._name, expression),
			() => undefined,
		);
	}

	/** Responsibilities: _nested factory array bindings_. **/
	private append_nested_array(pattern: ts.ArrayBindingPattern, initializer: ts.Expression): void {
		const traversal = new TypeScriptFactoryArrayBindingTraversal(
			this._name,
			this._expression_names,
			this._sources,
			this._object_sources,
			this._ast_adapters,
		);
		const nested = traversal.nested_expressions(pattern, initializer);
		for (const expression of nested.values()) {
			this._expressions.set(this._name, expression);
		}
	}

	/** Responsibilities: _array binding element expansion_. **/
	private append_binding_element(context: BindingSourceContext): void {
		const object_binding = this._typescript.declaration_structure.object_binding_pattern(context.element.name).visit(
			() => {
				this.append_object_binding({ element: context.element, value: context.value });
				return true;
			},
			() => false,
		);
		if (object_binding) {
			return;
		}
		this._typescript.syntax.identifier(context.element.name).visit(
			(identifier) => this.append_named_binding(identifier, context.source),
			() => undefined,
		);
	}

	/** Responsibilities: _array binding expression traversal_. **/
	private append_expression(element: ts.Node, value: ts.Expression): void {
		const source = this._expression_names.unwrap_transparent_expression(value);
		if (this.append_array_binding(element, source)) {
			return;
		}
		this._typescript.declaration_structure.binding_element(element).visit(
			(binding_element) => this.append_binding_element({ element: binding_element, value, source }),
			() => undefined,
		);
	}

	/** Responsibilities: _array binding traversal setup_. **/
	public constructor(
		name: string,
		expression_names: ExpressionNamesContract,
		sources: TypeScriptFactoryArraySourcesContract,
		object_sources: FactoryObjectSourcesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._name = name;
		this._expression_names = expression_names;
		this._sources = sources;
		this._object_sources = object_sources;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._expressions = new Map<string, ts.FunctionLikeDeclarationBase>();
	}

	/** Responsibilities: _array factory binding traversal_. **/
	public binding_expressions(
		binding: ts.ArrayBindingPattern,
		values: readonly ts.Expression[],
	): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		for (let index = 0; index < binding.elements.length; index += 1) {
			const element = binding.elements[index];
			const value = values[index];
			if (element === undefined) {
				continue;
			}
			if (value === undefined) {
				continue;
			}
			this.append_expression(element, value);
		}
		return this._expressions;
	}

	/** Responsibilities: _nested factory binding traversal_. **/
	public nested_expressions(
		binding: ts.ArrayBindingPattern,
		initializer: ts.Expression,
	): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		this._sources.append(initializer, (values) => {
			for (const [alias_name, expression] of this.binding_expressions(binding, values)) {
				this._expressions.set(alias_name, expression);
			}
		});
		return this._expressions;
	}
}
