import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import type { DestructuredAliasCollectorContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { DestructuredAliasScopeOptions } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _scope destructured aliases_, _nested alias propagation_. **/
export class DestructuredAliasScope implements DestructuredAliasCollectorContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _alias_names: Set<string>;
	private readonly _scope: ts.Node;
	private readonly _collected_scopes: WeakSet<ts.Node>;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _alias name addition_. **/
	private append_name(name: string): boolean {
		if (name === "") {
			return false;
		}
		if (this._alias_names.has(name)) {
			return false;
		}
		this._alias_names.add(name);
		return true;
	}

	/** Responsibilities: _callable nested alias_. **/
	private append_value(name: string, value: ts.Expression): boolean {
		const current = this._expression_aliases.unwrapped(value);
		if (!this._expression_adapters.shape.is_identifier(current)) {
			if (!this._fake_object.fake_object(current)) {
				return false;
			}
			return this.append_name(name);
		}
		if (this._alias_names.has(current.text)) {
			return this.append_name(name);
		}
		if (!this._fake_object.fake_object(current)) {
			return false;
		}
		return this.append_name(name);
	}

	/** Responsibilities: _nested object aliases_. **/
	private append_nested(binding: ts.BindingName, value: ts.Expression): boolean {
		const current = this._expression_aliases.unwrapped(value);
		if (this._expression_adapters.shape.is_identifier(binding)) {
			return this.append_value(binding.text, current);
		}
		if (this._declaration_adapters.members.is_object_pattern(binding)) {
			return this._typescript_adapters.expression_shape.object_literal_expression(current).visit(
				(object_literal) => this.append_object_elements(binding, object_literal),
				() => false,
			);
		}
		if (this._declaration_adapters.members.is_array_pattern(binding)) {
			if (!this._expression_adapters.shape.is_array_literal(current)) {
				return false;
			}
			return this.append_array_elements(binding, current);
		}
		return false;
	}

	/** Responsibilities: _object alias element_. **/
	private append_object_element(element: ts.BindingElement, initializer: ts.ObjectLiteralExpression): boolean {
		const source_name = this._expression_names.static_binding_name(element);
		const property = initializer.properties.find(
			(candidate) => this._expression_names.static_element_name(candidate) === source_name,
		);
		if (property === undefined) {
			return false;
		}
		return this._typescript_adapters.expression_shape.property_assignment(property).visit(
			(assignment) => this.append_nested(element.name, assignment.initializer),
			() => false,
		);
	}

	/** Responsibilities: _object alias elements_. **/
	private append_object_elements(binding: ts.ObjectBindingPattern, initializer: ts.ObjectLiteralExpression): boolean {
		let changed = false;
		for (const element of binding.elements) {
			if (!this._declaration_adapters.members.is_binding_element(element)) {
				continue;
			}
			if (this.append_object_element(element, initializer)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _array alias element_. **/
	private append_array_element(
		binding: ts.ArrayBindingPattern,
		initializer: ts.ArrayLiteralExpression,
		index: number,
	): boolean {
		const element = binding.elements[index];
		const value = initializer.elements[index];
		if (element === undefined) {
			return false;
		}
		if (value === undefined) {
			return false;
		}
		if (this._expression_adapters.shape.is_spread_element(value)) {
			return false;
		}
		if (!this._declaration_adapters.members.is_binding_element(element)) {
			return false;
		}
		return this.append_nested(element.name, value);
	}

	/** Responsibilities: _array alias elements_. **/
	private append_array_elements(binding: ts.ArrayBindingPattern, initializer: ts.ArrayLiteralExpression): boolean {
		let changed = false;
		for (let index = 0; index < binding.elements.length; index += 1) {
			if (this.append_array_element(binding, initializer, index)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _destructured alias binding_. **/
	private append_binding(node: ts.VariableDeclaration): boolean {
		if (node.initializer === undefined) {
			return false;
		}
		const initializer = this._expression_aliases.unwrapped(node.initializer);
		const binding_name = node.name;
		if (this._declaration_adapters.members.is_object_pattern(binding_name)) {
			return this._typescript_adapters.expression_shape.object_literal_expression(initializer).visit(
				(object_literal) => this.append_object_elements(binding_name, object_literal),
				() => false,
			);
		}
		if (this._declaration_adapters.members.is_array_pattern(binding_name)) {
			if (!this._expression_adapters.shape.is_array_literal(initializer)) {
				return false;
			}
			return this.append_array_elements(binding_name, initializer);
		}
		return false;
	}

	/** Responsibilities: _scope alias collection_. **/
	private append_scope(node: ts.Node): boolean {
		let changed = false;
		if (this._declaration_adapters.members.is_variable_declaration(node)) {
			if (this.append_binding(node)) {
				changed = true;
			}
		}
		node.forEachChild((child) => {
			if (this.append_scope(child)) {
				changed = true;
			}
		});
		return changed;
	}

	/** Responsibilities: _scope alias indexing_. **/
	private collect_aliases(): void {
		if (this._collected_scopes.has(this._scope)) {
			return;
		}
		let changed = true;
		while (changed) {
			changed = this.append_scope(this._scope);
		}
		this._collected_scopes.add(this._scope);
	}

	/** Responsibilities: _scope alias initialization_. **/
	public constructor(options: DestructuredAliasScopeOptions) {
		this._scope = options.scope;
		this._declaration_adapters = options.ast_adapters.declarations;
		this._expression_adapters = options.ast_adapters.expressions;
		this._typescript_adapters = options.ast_adapters.typescript;
		this._expression_names = options.expression_names;
		this._expression_aliases = new TypeScriptExpressionAliases(
			"",
			options.declaration_index,
			options.expression_names,
			options.expression_adapters,
		);
		this._fake_object = options.fake_object;
		this._alias_names = new Set();
		this._collected_scopes = new WeakSet();
	}

	/** Responsibilities: _scope alias resolution_. **/
	public aliases(): ReadonlySet<string> {
		this.collect_aliases();
		return this._alias_names;
	}

	/** Responsibilities: _scope alias membership_. **/
	public contains(alias_name: string): boolean {
		this.collect_aliases();
		return this._alias_names.has(alias_name);
	}
}
