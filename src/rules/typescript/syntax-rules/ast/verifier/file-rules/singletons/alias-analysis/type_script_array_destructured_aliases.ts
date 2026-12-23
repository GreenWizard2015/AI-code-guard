import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptArrayDestructuredAliasesContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNamespaceAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _array alias registration_, _destructured target resolution_. **/
export class TypeScriptArrayDestructuredAliases implements TypeScriptArrayDestructuredAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _names: Set<string>;
	private readonly _sources: Map<string, ts.ArrayLiteralExpression>;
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

	/** Responsibilities: _collection array alias binding_. **/
	private append_array_alias(
		initializer: ts.ArrayLiteralExpression,
		element: ts.BindingElement,
		index: number,
	): boolean {
		return this._typescript.syntax.identifier(element.name).visit(
			(binding_name) => {
				const source = initializer.elements[index];
				if (source === undefined) {
					return false;
				}
				const is_spread_element = this._typescript.expression_construction.spread_element(source).visit(
					() => true,
					() => false,
				);
				if (is_spread_element) {
					return false;
				}
				const expression = this._expression_names.unwrap_transparent_expression(source);
				const target = this._typescript.syntax.identifier(expression).visit(
					(identifier) => identifier.text,
					() => this._namespace_aliases.target(expression),
				);
				return this.append_name_alias(binding_name.text, target);
			},
			() => false,
		);
	}

	/** Responsibilities: _collection array binding aliases_. **/
	private append_elements(
		initializer: ts.ArrayLiteralExpression,
		elements: readonly ts.ArrayBindingElement[],
	): boolean {
		let changed = false;
		for (let index = 0; index < elements.length; index += 1) {
			const element = elements[index];
			if (element === undefined) {
				continue;
			}
			const alias_added = this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append_array_alias(initializer, binding_element, index),
				() => false,
			);
			if (alias_added) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _collection array source aliases_. **/
	private append_source(initializer: ts.Expression, elements: readonly ts.ArrayBindingElement[]): boolean {
		let source_expression = this._expression_names.unwrap_transparent_expression(initializer);
		const source_found = this._typescript.syntax.identifier(source_expression).visit(
			(identifier) => {
				const source = this._sources.get(identifier.text);
				if (source === undefined) {
					return false;
				}
				source_expression = source;
				return true;
			},
			() => true,
		);
		if (!source_found) {
			return false;
		}
		return this._typescript.expression_construction.array_literal_expression(source_expression).visit(
			(array_literal) => this.append_elements(array_literal, elements),
			() => false,
		);
	}

	/** Responsibilities: _array literal alias registration_. **/
	private register_array_source(name: string, initializer: ts.Expression): void {
		let source_expression = this._expression_names.unwrap_transparent_expression(initializer);
		let source_found = true;
		this._typescript.syntax.identifier(source_expression).visit(
			(identifier) => {
				const source = this._sources.get(identifier.text);
				if (source === undefined) {
					source_found = false;
					return;
				}
				source_expression = source;
			},
			() => undefined,
		);
		if (!source_found) {
			return;
		}
		this._typescript.expression_construction.array_literal_expression(source_expression).visit(
			(array_literal) => this._sources.set(name, array_literal),
			() => undefined,
		);
	}

	/** Responsibilities: _collection array source registration_. **/
	private register_source(declaration: ts.VariableDeclaration): void {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return;
		}
		this._typescript.syntax.identifier(declaration.name).visit(
			(name) => this.register_array_source(name.text, initializer),
			() => undefined,
		);
	}

	/** Responsibilities: _initialization array alias names_. **/
	public constructor(
		names: Set<string>,
		expression_names: ExpressionNamesContract,
		namespace_aliases: TypeScriptNamespaceAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._sources = new Map<string, ts.ArrayLiteralExpression>();
		this._names = names;
		this._namespace_aliases = namespace_aliases;
		this._typescript = typescript;
	}

	/** Responsibilities: _collection array alias sources_. **/
	public register_sources(declarations: readonly ts.VariableDeclaration[]): void {
		for (const declaration of declarations) {
			this.register_source(declaration);
		}
	}

	/** Responsibilities: _collection array destructured aliases_. **/
	public array_aliases(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.declaration_structure.array_binding_pattern(declaration.name).visit(
			(binding) => this.append_source(initializer, binding.elements),
			() => false,
		);
	}
}
