import type { ArrayStateInspectorContract, CallAliasesContract, ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptArrayCallableDeclarationsContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _array results_, _callable resolution_. **/
export class TypeScriptArrayStateInspector implements ArrayStateInspectorContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _call_aliases: CallAliasesContract;
	private readonly _callable_declarations: TypeScriptArrayCallableDeclarationsContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _invocation alias name_. **/
	private invocation_name(expression: ts.CallExpression, aliases: ReadonlyMap<string, string>): string {
		const name = this._call_aliases.call_name(expression);
		const resolved = aliases.get(name);
		if (resolved !== undefined) {
			return resolved;
		}
		return name;
	}

	/** Responsibilities: _callable name lookup_. **/
	private indexed_call_name(expression: ts.Expression, aliases: ReadonlyMap<string, string>): string {
		const unwrapped_expression = this._expression_names.unwrap_transparent_expression(expression);
		return this._typescript.expression_construction.call_expression(unwrapped_expression).visit(
			(call_expression) => this.invocation_name(call_expression, aliases),
			() =>
				this._typescript.syntax.identifier(unwrapped_expression).visit(
					(identifier) => aliases.get(identifier.text) ?? "",
					() => "",
				),
		);
	}

	/** Responsibilities: _zero-index array access_. **/
	private zero_index_access(array_access_call: ts.CallExpression): boolean {
		return this._typescript.expression_shape.property_access_expression(array_access_call.expression).visit(
			(access) => {
				if (access.name.text !== "at" || array_access_call.arguments.length !== 1) {
					return false;
				}
				const argument_node = array_access_call.arguments.at(0);
				if (argument_node === undefined) {
					return false;
				}
				const argument = this._expression_names.unwrap_transparent_expression(argument_node);
				return this._typescript.syntax.numeric_literal(argument).visit(
					(literal) => literal.text === "0",
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _array access callable name_. **/
	private at_access_name(array_access_call: ts.CallExpression, method_source: ts.SourceFile): string {
		if (!this.zero_index_access(array_access_call)) {
			return "";
		}
		return this._typescript.expression_shape.property_access_expression(array_access_call.expression).visit(
			(access) => this.indexed_call_name(access.expression, this._call_aliases.names(method_source)),
			() => "",
		);
	}

	/** Responsibilities: _single array binding element_. **/
	private single_binding(direct_pattern: ts.ArrayBindingPattern): boolean {
		const element = direct_pattern.elements.at(0);
		if (direct_pattern.elements.length !== 1 || element === undefined) {
			return false;
		}
		return this._typescript.syntax.omitted_expression(element).visit(
			() => false,
			() =>
				this._typescript.declaration_structure.binding_element(element).visit(
					(binding) => binding.dotDotDotToken === undefined,
					() => false,
				),
		);
	}

	/** Responsibilities: _indexed array binding detection_. **/
	private indexed_binding(binding: ts.ArrayBindingElement): boolean {
		return !this._typescript.syntax.omitted_expression(binding).visit(
			() => true,
			() =>
				this._typescript.declaration_structure.binding_element(binding).visit(
					(candidate) => candidate.dotDotDotToken !== undefined,
					() => true,
				),
		);
	}

	/** Responsibilities: _array binding initializer analysis_. **/
	private binding_initializer(initializer_pattern: ts.ArrayBindingPattern): boolean {
		return this._typescript.member_declaration.variable_declaration(initializer_pattern.parent).visit(
			(variable) =>
				variable.initializer !== undefined &&
				this.single_item_expression(variable.initializer, initializer_pattern.getSourceFile()),
			() => false,
		);
	}

	/** Responsibilities: _array state composition_. **/
	public constructor(
		expression_names: ExpressionNamesContract,
		call_aliases: CallAliasesContract,
		callable_declarations: TypeScriptArrayCallableDeclarationsContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._call_aliases = call_aliases;
		this._callable_declarations = callable_declarations;
		this._typescript = typescript;
	}

	/** Responsibilities: _single-item array classification_. **/
	public single_item_expression(call_expression: ts.Expression, analyzed_file: ts.SourceFile): boolean {
		const name = this.indexed_call_name(call_expression, this._call_aliases.names(analyzed_file));
		if (name.length === 0) {
			return false;
		}
		const callables = this._callable_declarations.collect_index(analyzed_file).get(name);
		if (callables === undefined) {
			return false;
		}
		return callables.some((callable) => this._callable_declarations.single_item_callable(callable));
	}

	/** Responsibilities: _single-item method detection_. **/
	public single_item_method(array_method_call: ts.CallExpression, method_source: ts.SourceFile): boolean {
		const name = this.at_access_name(array_method_call, method_source);
		if (name.length === 0) {
			return false;
		}
		const callables = this._callable_declarations.collect_index(method_source).get(name);
		if (callables === undefined) {
			return false;
		}
		return callables.some((callable) => this._callable_declarations.single_item_callable(callable));
	}

	/** Responsibilities: _single-item result binding detection_. **/
	public single_item_binding(binding_pattern: ts.ArrayBindingPattern): boolean {
		if (this.single_binding(binding_pattern)) {
			return true;
		}
		const has_indexed_binding = binding_pattern.elements.some((binding) => this.indexed_binding(binding));
		return has_indexed_binding && this.binding_initializer(binding_pattern);
	}
}
