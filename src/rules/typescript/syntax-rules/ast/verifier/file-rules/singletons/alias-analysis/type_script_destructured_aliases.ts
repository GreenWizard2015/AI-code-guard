import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptDestructuredAliasesContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNamespaceAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object binding alias resolution_, _class alias registration_. **/
export class TypeScriptDestructuredAliases implements TypeScriptDestructuredAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _names: Set<string>;
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _namespace_aliases: TypeScriptNamespaceAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _collection class alias name_. **/
	private append_name_alias(name: string, target: string): boolean {
		if (target === "") {
			return false;
		}
		if (!this._names.has(target)) {
			return false;
		}
		if (this._names.has(name)) {
			return false;
		}
		this._names.add(name);
		return true;
	}

	/** Responsibilities: _object property target_. **/
	private property_target(property: ts.ObjectLiteralElementLike, property_name: string): string {
		return this._typescript.expression_shape.spread_assignment(property).visit(
			(spread) => {
				const unwrapped_source = this._expression_names.unwrap_transparent_expression(spread.expression);
				const source = this._typescript.syntax.identifier(unwrapped_source).visit(
					(identifier) => this._object_sources.get(identifier.text) ?? unwrapped_source,
					() => unwrapped_source,
				);
				return this._typescript.expression_shape.object_literal_expression(source).visit(
					(object_literal) => this.object_property_target(object_literal, property_name),
					() => "",
				);
			},
			() => {
				if (property.name === undefined) {
					return "";
				}
				if (this._expression_names.static_property_name(property.name) !== property_name) {
					return "";
				}
				return this._typescript.expression_shape.shorthand_property_assignment(property).visit(
					(shorthand) => shorthand.name.text,
					() => this.assigned_target(property),
				);
			},
		);
	}

	/** Responsibilities: _assigned object property target_. **/
	private assigned_target(property: ts.ObjectLiteralElementLike): string {
		return this._typescript.expression_shape.property_assignment(property).visit(
			(assignment) => {
				const value = this._expression_names.unwrap_transparent_expression(assignment.initializer);
				return this._typescript.syntax.identifier(value).visit(
					(identifier) => identifier.text,
					() => this._namespace_aliases.target(value),
				);
			},
			() => "",
		);
	}

	/** Responsibilities: _resolution object property target_. **/
	private object_property_target(initializer: ts.ObjectLiteralExpression, property_name: string): string {
		for (let index = initializer.properties.length - 1; index >= 0; index -= 1) {
			const property = initializer.properties[index];
			if (property === undefined) {
				continue;
			}
			const target = this.property_target(property, property_name);
			if (target !== "") {
				return target;
			}
		}
		return "";
	}

	/** Responsibilities: _collection object alias binding_. **/
	private append_object_alias(element: ts.BindingElement, target: string): boolean {
		return this._typescript.syntax.identifier(element.name).visit(
			(name) => {
				let resolved_target = target;
				if (resolved_target === "" && element.initializer !== undefined) {
					const value = this._expression_names.unwrap_transparent_expression(element.initializer);
					resolved_target = this._typescript.syntax.identifier(value).visit(
						(identifier) => identifier.text,
						() => this._namespace_aliases.target(value),
					);
				}
				return this.append_name_alias(name.text, resolved_target);
			},
			() => false,
		);
	}

	/** Responsibilities: _collection object binding aliases_. **/
	private append_object_elements(
		initializer: ts.ObjectLiteralExpression,
		elements: readonly ts.BindingElement[],
	): boolean {
		let changed = false;
		for (const element of elements) {
			const property_name = this._typescript.syntax.identifier(element.name).visit(
				() => this._expression_names.static_binding_name(element),
				() => "",
			);
			if (property_name === "") {
				continue;
			}
			const target = this.object_property_target(initializer, property_name);
			if (this.append_object_alias(element, target)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _collection object source aliases_. **/
	private append_object_source(initializer: ts.Expression, elements: readonly ts.BindingElement[]): boolean {
		const source_expression = this._expression_names.unwrap_transparent_expression(initializer);
		return this._typescript.syntax.identifier(source_expression).visit(
			(identifier) => {
				const source = this._object_sources.get(identifier.text);
				if (source === undefined) {
					return false;
				}
				return this.append_object_elements(source, elements);
			},
			() =>
				this._typescript.expression_shape.object_literal_expression(source_expression).visit(
					(object_literal) => this.append_object_elements(object_literal, elements),
					() => false,
				),
		);
	}

	/** Responsibilities: _collection object source registration_. **/
	private register_object_source(declaration: ts.VariableDeclaration): void {
		this._typescript.syntax.identifier(declaration.name).visit(
			(name) => {
				if (declaration.initializer === undefined) {
					return;
				}
				const source_expression = this._expression_names.unwrap_transparent_expression(declaration.initializer);
				this._typescript.syntax.identifier(source_expression).visit(
					(identifier) => {
						const source = this._object_sources.get(identifier.text);
						if (source === undefined) {
							return undefined;
						}
						return this._object_sources.set(name.text, source);
					},
					() =>
						this._typescript.expression_shape.object_literal_expression(source_expression).visit(
							(object_literal) => this._object_sources.set(name.text, object_literal),
							() => undefined,
						),
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _initialization destructured alias names_. **/
	public constructor(
		names: Set<string>,
		expression_names: ExpressionNamesContract,
		namespace_aliases: TypeScriptNamespaceAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._object_sources = new Map<string, ts.ObjectLiteralExpression>();
		this._names = names;
		this._namespace_aliases = namespace_aliases;
		this._typescript = typescript;
	}

	/** Responsibilities: _collection destructured alias sources_. **/
	public register_sources(declarations: readonly ts.VariableDeclaration[]): void {
		for (const declaration of declarations) {
			this.register_object_source(declaration);
		}
	}

	/** Responsibilities: _collection object destructured aliases_. **/
	public object_aliases(declaration: ts.VariableDeclaration): boolean {
		return this._typescript.declaration_structure.object_binding_pattern(declaration.name).visit(
			(pattern) => {
				if (declaration.initializer === undefined) {
					return false;
				}
				return this.append_object_source(declaration.initializer, pattern.elements);
			},
			() => false,
		);
	}
}
