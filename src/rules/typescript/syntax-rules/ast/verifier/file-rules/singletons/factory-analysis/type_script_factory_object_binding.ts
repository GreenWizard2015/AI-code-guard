import type { TypeScriptFactoryObjectBindingOptions } from "src/contracts/protocols/lint_runtime_protocols";
import type { FactoryBindingSource } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptFactoryObjectPropertiesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _factory binding source_, _factory binding expressions_. **/
export class TypeScriptFactoryObjectBinding {
	private readonly _binding: ts.ObjectBindingPattern;
	private readonly _initializer: ts.Expression;
	private readonly _name: string;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _properties: TypeScriptFactoryObjectPropertiesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _matching binding source_. **/
	private literal_source(initializer: ts.ObjectLiteralExpression): string {
		for (const element of this._binding.elements) {
			const resolution = this.binding_source(element, initializer);
			if (resolution.matched) {
				return resolution.source;
			}
		}
		return "";
	}

	/** Responsibilities: _binding element source resolution_. **/
	private binding_source(element: ts.BindingElement, initializer: ts.ObjectLiteralExpression): FactoryBindingSource {
		let matched = false;
		let source = "";
		this._typescript.declaration_structure.binding_element(element).visit(
			(binding_element) =>
				this._typescript.syntax.identifier(binding_element.name).visit(
					(name) => {
						if (name.text !== this._name) {
							return;
						}
						matched = true;
						const property_name = this._expression_names.static_binding_name(binding_element);
						source = this._properties.property_context(initializer, property_name).source();
					},
					() => undefined,
				),
			() => undefined,
		);
		return { matched, source };
	}

	/** Responsibilities: _object binding expression registration_. **/
	private append_binding_expressions(
		source: ts.ObjectLiteralExpression,
		expressions: Map<string, ts.FunctionLikeDeclarationBase>,
	): void {
		for (const [alias_name, expression] of this._properties.binding_expressions(source, this._binding, this._name)) {
			expressions.set(alias_name, expression);
		}
	}

	/** Responsibilities: _factory object binding context_. **/
	public constructor(options: TypeScriptFactoryObjectBindingOptions, typescript: TypeScriptModuleAdapterDependencies) {
		this._binding = options.binding;
		this._initializer = options.initializer;
		this._name = options.name;
		this._expression_names = options.expression_names;
		this._object_sources = options.object_sources;
		this._properties = options.properties;
		this._typescript = typescript;
	}

	/** Responsibilities: _object binding expression accumulation_. **/
	public append_expressions(expressions: Map<string, ts.FunctionLikeDeclarationBase>): void {
		const source = this._expression_names.unwrap_transparent_expression(this._initializer);
		this._typescript.syntax.identifier(source).visit(
			(identifier) => {
				const object_source = this._object_sources.get(identifier.text);
				if (object_source !== undefined) {
					this.append_binding_expressions(object_source, expressions);
				}
			},
			() =>
				this._typescript.expression_shape.object_literal_expression(source).visit(
					(literal) => this.append_binding_expressions(literal, expressions),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _object binding source_. **/
	public source(): string {
		const expression = this._expression_names.unwrap_transparent_expression(this._initializer);
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => {
				const source = this._object_sources.get(identifier.text);
				if (source === undefined) {
					return "";
				}
				return this.literal_source(source);
			},
			() =>
				this._typescript.expression_shape.object_literal_expression(expression).visit(
					(literal) => this.literal_source(literal),
					() => "",
				),
		);
	}
}
