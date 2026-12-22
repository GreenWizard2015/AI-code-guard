import type { ObjectCallableBindingPatternState } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable alias discovery_, _binding pattern traversal_. **/
export class ObjectCallableBindingPatterns {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _fake_object: FakeObjectContract;
	private readonly _aliases: Set<string>;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable alias addition_. **/
	private append_name(name: string): boolean {
		if (name === "") {
			return false;
		}
		if (this._aliases.has(name)) {
			return false;
		}
		this._aliases.add(name);
		return true;
	}

	/** Responsibilities: _callable value alias_. **/
	private append_value(name: string, value: ts.Expression): boolean {
		if (this._declaration_adapters.callables.is_arrow_function(value)) {
			return this.append_name(name);
		}
		if (!this._declaration_adapters.callables.is_function_expression(value)) {
			return false;
		}
		return this.append_name(name);
	}

	/** Responsibilities: _nested callable binding_. **/
	private append_nested(binding: ts.BindingName, initializer: ts.Expression): boolean {
		if (this._expression_adapters.shape.is_identifier(binding)) {
			return this.append_value(binding.text, initializer);
		}
		if (this._declaration_adapters.members.is_object_pattern(binding)) {
			return this._typescript_adapters.expression_shape.object_literal_expression(initializer).visit(
				(object_literal) => this.append_object_elements(binding, object_literal),
				() => false,
			);
		}
		if (!this._declaration_adapters.members.is_array_pattern(binding)) {
			return false;
		}
		if (!this._expression_adapters.shape.is_array_literal(initializer)) {
			return false;
		}
		return this.append_array_elements(binding, initializer);
	}

	/** Responsibilities: _callable object element_. **/
	private append_object_element(element: ts.BindingElement, initializer: ts.ObjectLiteralExpression): boolean {
		const source_name = this._expression_names.static_binding_name(element);
		const property = initializer.properties.find(
			(candidate) => this._expression_names.static_element_name(candidate) === source_name,
		);
		if (property === undefined) {
			return false;
		}
		if (this._fake_object.callable_member(property)) {
			if (this._expression_adapters.shape.is_identifier(element.name)) {
				return this.append_name(element.name.text);
			}
		}
		return this._typescript_adapters.expression_shape.property_assignment(property).visit(
			(assignment) => this.append_nested(element.name, assignment.initializer),
			() => false,
		);
	}

	/** Responsibilities: _callable object elements_. **/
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

	/** Responsibilities: _callable array element_. **/
	private append_array_element(element: ts.ArrayBindingElement, value: ts.Expression): boolean {
		if (!this._declaration_adapters.members.is_binding_element(element)) {
			return false;
		}
		if (element.dotDotDotToken) {
			return false;
		}
		return this.append_nested(element.name, value);
	}

	/** Responsibilities: _array binding slot_. **/
	private append_array_slot(
		binding: ts.ArrayBindingPattern,
		initializer: ts.ArrayLiteralExpression,
		index: number,
	): boolean {
		const element = binding.elements[index];
		if (element === undefined) {
			return false;
		}
		const value = initializer.elements[index];
		if (value === undefined) {
			return false;
		}
		if (this._expression_adapters.shape.is_omitted_expression(value)) {
			return false;
		}
		if (this._expression_adapters.shape.is_spread_element(value)) {
			return false;
		}
		return this.append_array_element(element, value);
	}

	/** Responsibilities: _callable array elements_. **/
	private append_array_elements(binding: ts.ArrayBindingPattern, initializer: ts.ArrayLiteralExpression): boolean {
		let changed = false;
		for (let index = 0; index < binding.elements.length; index += 1) {
			if (this.append_array_slot(binding, initializer, index)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _callable named alias_. **/
	private append_named_binding(alias_name: ts.Identifier, source_name: ts.Identifier): boolean {
		if (!this._aliases.has(source_name.text)) {
			return false;
		}
		return this.append_name(alias_name.text);
	}

	/** Responsibilities: _pattern dependency setup_. **/
	public constructor(state: ObjectCallableBindingPatternState) {
		this._expression_names = state.expression_names;
		this._fake_object = state.fake_object;
		this._aliases = state.aliases;
		this._declaration_adapters = state.declaration_adapters;
		this._expression_adapters = state.expression_adapters;
		this._typescript_adapters = state.typescript_adapters;
	}

	/** Responsibilities: _destructured callable aliases_. **/
	public append_pattern(name: ts.BindingName, initializer: ts.Expression): boolean {
		if (this._declaration_adapters.members.is_object_pattern(name)) {
			return this._typescript_adapters.expression_shape.object_literal_expression(initializer).visit(
				(object_literal) => this.append_object_elements(name, object_literal),
				() => false,
			);
		}
		if (!this._declaration_adapters.members.is_array_pattern(name)) {
			return false;
		}
		if (!this._expression_adapters.shape.is_array_literal(initializer)) {
			return false;
		}
		return this.append_array_elements(name, initializer);
	}

	/** Responsibilities: _callable declaration alias collection_. **/
	public append_declaration(declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		if (this._expression_adapters.shape.is_identifier(declaration.name)) {
			if (!this._expression_adapters.shape.is_identifier(initializer)) {
				return false;
			}
			return this.append_named_binding(declaration.name, initializer);
		}
		return this.append_pattern(declaration.name, initializer);
	}
}
