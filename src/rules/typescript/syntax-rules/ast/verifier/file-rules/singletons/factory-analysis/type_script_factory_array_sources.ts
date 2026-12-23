import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryArrayBindingData,
	TypeScriptFactoryArrayObjectSourcesContract,
	TypeScriptFactoryArraySourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryArrayObjectSources } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_object_sources";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { CallableArrayValuesVisitor } from "src/runtime_types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _array factory source registration_, _array initializer resolution_. **/
export class TypeScriptFactoryArraySources implements TypeScriptFactoryArraySourcesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _array_sources: Map<string, ts.ArrayLiteralExpression>;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _binding_source_cache: Map<string, TypeScriptFactoryArrayObjectSourcesContract>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module variable collection_. **/
	private variable_declarations(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		this.append_variable_declarations(this._source_file, declarations);
		return declarations;
	}

	/** Responsibilities: _module variable traversal_. **/
	private append_variable_declarations(node: ts.Node, declarations: ts.VariableDeclaration[]): void {
		if (this.is_scope_boundary(node)) {
			return;
		}
		const declaration = this._typescript.member_declaration.variable_declaration(node).visit(
			(value) => value,
			() => undefined,
		);
		if (declaration !== undefined) {
			declarations.push(declaration);
			return;
		}
		this._typescript.traversal.for_each_child(node, (child) => this.append_variable_declarations(child, declarations));
	}

	/** Responsibilities: _variable traversal boundary_. **/
	private is_scope_boundary(node: ts.Node): boolean {
		const is_callable = this._typescript.callable_declaration.function_like(node).visit(
			() => true,
			() => false,
		);
		if (is_callable) {
			return true;
		}
		return this._typescript.declaration_structure.class_like(node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _array spread values_. **/
	private append_array_value(values: ts.Expression[], element: ts.Expression): void {
		this._typescript.expression_construction.spread_element(element).visit(
			(spread) => {
				const source = this._expression_names.unwrap_transparent_expression(spread.expression);
				this._typescript.expression_construction.array_literal_expression(source).visit(
					(array) => {
						values.push(...this.elements(array));
					},
					() =>
						this._typescript.syntax.identifier(source).visit(
							(identifier) => {
								const array_source = this._array_sources.get(identifier.text);
								if (array_source !== undefined) {
									values.push(...this.elements(array_source));
								}
							},
							() => undefined,
						),
				);
			},
			() => {
				values.push(element);
			},
		);
	}

	/** Responsibilities: _array source registration_. **/
	private append_source(declaration: ts.VariableDeclaration): boolean {
		return this._typescript.syntax.identifier(declaration.name).visit(
			(name) => {
				if (declaration.initializer === undefined) {
					return false;
				}
				const initializer = this._expression_names.unwrap_transparent_expression(declaration.initializer);
				return this._typescript.expression_construction.array_literal_expression(initializer).visit(
					(array) => this.append_literal_source(name.text, array),
					() =>
						this._typescript.syntax.identifier(initializer).visit(
							(identifier) => this.append_alias_source(name.text, identifier.text),
							() => false,
						),
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _register array literal_. **/
	private append_literal_source(array_name: string, source: ts.ArrayLiteralExpression): boolean {
		if (this._array_sources.has(array_name)) {
			return false;
		}
		this._array_sources.set(array_name, source);
		return true;
	}

	/** Responsibilities: _register array alias_. **/
	private append_alias_source(array_name: string, alias_name: string): boolean {
		const source = this._array_sources.get(alias_name);
		if (source === undefined) {
			return false;
		}
		if (this._array_sources.has(array_name)) {
			return false;
		}
		this._array_sources.set(array_name, source);
		return true;
	}

	/** Responsibilities: _array source collection_. **/
	private register_array_sources(): void {
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of this.variable_declarations()) {
				if (this.append_source(declaration)) {
					changed = true;
				}
			}
		}
	}

	/** Responsibilities: _binding initializer values_. **/
	private values_from_initializer(initializer: ts.Expression): readonly ts.Expression[] {
		const source = this._expression_names.unwrap_transparent_expression(initializer);
		return this._typescript.expression_construction.array_literal_expression(source).visit(
			(array) => this.elements(array),
			() =>
				this._typescript.syntax.identifier(source).visit(
					(identifier) => {
						const array_source = this._array_sources.get(identifier.text);
						if (array_source === undefined) {
							return [];
						}
						return this.elements(array_source);
					},
					() => [],
				),
		);
	}

	/** Responsibilities: _named binding source resolver_. **/
	private binding_sources(factory_name: string): TypeScriptFactoryArrayObjectSourcesContract {
		const cached = this._binding_source_cache.get(factory_name);
		if (cached !== undefined) {
			return cached;
		}
		const resolver = new TypeScriptFactoryArrayObjectSources(
			factory_name,
			this._object_sources,
			this,
			this._expression_names,
			this._typescript,
		);
		this._binding_source_cache.set(factory_name, resolver);
		return resolver;
	}

	/** Responsibilities: _initialization factory array sources_. **/
	public constructor(
		source_file: ts.SourceFile,
		object_sources: FactoryObjectSourcesContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._typescript = ast_adapters.typescript;
		this._expression_names = expression_names;
		this._array_sources = new Map<string, ts.ArrayLiteralExpression>();
		this._binding_source_cache = new Map<string, TypeScriptFactoryArrayObjectSourcesContract>();
		this._source_file = source_file;
		this._object_sources = object_sources;
	}

	/** Responsibilities: _array source dispatch_. **/
	public append(expression: ts.Expression, visitor: CallableArrayValuesVisitor): void {
		this.register_array_sources();
		const source = this._expression_names.unwrap_transparent_expression(expression);
		this._typescript.expression_construction.array_literal_expression(source).visit(
			(array) => visitor(this.elements(array)),
			() =>
				this._typescript.syntax.identifier(source).visit(
					(identifier) => {
						const array_source = this._array_sources.get(identifier.text);
						if (array_source !== undefined) {
							visitor(this.elements(array_source));
						}
					},
					() => undefined,
				),
		);
	}

	/** Responsibilities: _array binding data assembly_. **/
	public binding_data(declaration: ts.VariableDeclaration): TypeScriptFactoryArrayBindingData {
		return this._typescript.declaration_structure.array_binding_pattern(declaration.name).visit(
			(pattern) => {
				const elements: ts.BindingElement[] = [];
				for (const element of pattern.elements) {
					this._typescript.declaration_structure.binding_element(element).visit(
						(binding) => {
							elements.push(binding);
						},
						() => undefined,
					);
				}
				let values: readonly ts.Expression[] = [];
				if (declaration.initializer !== undefined) {
					this.register_array_sources();
					values = this.values_from_initializer(declaration.initializer);
				}
				return { elements, values };
			},
			() => ({ elements: [], values: [] }),
		);
	}

	/** Responsibilities: _array literal elements_. **/
	public elements(initializer: ts.ArrayLiteralExpression): readonly ts.Expression[] {
		const values: ts.Expression[] = [];
		for (const element of initializer.elements) {
			this.append_array_value(values, element);
		}
		return values;
	}

	/** Responsibilities: _array binding source resolution_. **/
	public binding_source(
		binding: ts.ArrayBindingPattern,
		values: readonly ts.Expression[],
		factory_name: string,
	): string {
		if (values.length === 0) {
			return "";
		}
		if (factory_name.length === 0) {
			return "";
		}
		const resolver = this.binding_sources(factory_name);
		return resolver.binding_source(binding, values);
	}
}
