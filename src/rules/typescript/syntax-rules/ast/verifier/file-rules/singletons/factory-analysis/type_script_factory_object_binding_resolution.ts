import type { CallableArraySourceResolver } from "src/analysis_types";
import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryObjectBindingResolutionContract,
	TypeScriptFactoryObjectBindingResolutionOptions,
	TypeScriptFactoryObjectBindingSourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { FactoryBindingSource } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _object binding resolution_, _nested binding traversal_. **/
export class TypeScriptFactoryObjectBindingResolution implements TypeScriptFactoryObjectBindingResolutionContract {
	private readonly _array_source: CallableArraySourceResolver;
	private readonly _binding: ts.ObjectBindingPattern;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _initializer: ts.ObjectLiteralExpression;
	private readonly _name: string;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _object_binding_sources: TypeScriptFactoryObjectBindingSourcesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _direct binding source_. **/
	private direct_binding_source(): string {
		for (const element of this._binding.elements) {
			const resolution = this.direct_element_source(element);
			if (resolution.matched) {
				return resolution.source;
			}
		}
		return "";
	}

	/** Responsibilities: _direct binding element source_. **/
	private direct_element_source(element: ts.Node): FactoryBindingSource {
		return this._typescript.declaration_structure.binding_element(element).visit(
			(binding) =>
				this._typescript.syntax.identifier(binding.name).visit(
					(name) => {
						if (name.text !== this._name) {
							return { matched: false, source: "" };
						}
						const property_name = this._expression_names.static_binding_name(binding);
						const source = this._object_binding_sources.property_source({
							initializer: this._initializer,
							property_name,
						});
						return { matched: true, source };
					},
					() => ({ matched: false, source: "" }),
				),
			() => ({ matched: false, source: "" }),
		);
	}

	/** Responsibilities: _nested object binding source_. **/
	private nested_object_source(value: ts.Expression, binding: ts.ObjectBindingPattern): string {
		let result = "";
		this._object_sources.append(value, (initializer) => {
			const resolution = new TypeScriptFactoryObjectBindingResolution({
				initializer,
				binding,
				name: this._name,
				array_source: this._array_source,
				object_binding_sources: this._object_binding_sources,
				expression_names: this._expression_names,
				object_sources: this._object_sources,
				typescript: this._typescript,
			});
			result = resolution.resolve();
		});
		return result;
	}

	/** Responsibilities: _nested binding element source_. **/
	private nested_element_source(element: ts.Node): FactoryBindingSource {
		let result: FactoryBindingSource = { matched: false, source: "" };
		this._typescript.declaration_structure.binding_element(element).visit(
			(binding) =>
				this._typescript.syntax.identifier(binding.name).visit(
					() => undefined,
					() => {
						result = { matched: true, source: this.nested_binding_source(binding) };
					},
				),
			() => undefined,
		);
		return result;
	}

	/** Responsibilities: _binding resolution initialization_. **/
	public constructor(options: TypeScriptFactoryObjectBindingResolutionOptions) {
		this._initializer = options.initializer;
		this._binding = options.binding;
		this._name = options.name;
		this._array_source = options.array_source;
		this._object_binding_sources = options.object_binding_sources;
		this._expression_names = options.expression_names;
		this._object_sources = options.object_sources;
		this._typescript = options.typescript;
	}

	/** Responsibilities: _nested binding source_. **/
	public nested_binding_source(element: ts.BindingElement): string {
		let result = "";
		const property_name = this._expression_names.static_binding_name(element);
		this._object_binding_sources.append_property_values(this._initializer, property_name, (value) => {
			this._typescript.declaration_structure.object_binding_pattern(element.name).visit(
				(binding) => {
					result = this.nested_object_source(value, binding);
				},
				() =>
					this._typescript.declaration_structure.array_binding_pattern(element.name).visit(
						(binding) => {
							result = this._array_source(binding, value, this._name);
						},
						() => undefined,
					),
			);
		});
		return result;
	}

	/** Responsibilities: _binding source resolution_. **/
	public resolve(): string {
		const direct = this.direct_binding_source();
		if (direct !== "") {
			return direct;
		}
		for (const element of this._binding.elements) {
			const resolution = this.nested_element_source(element);
			if (resolution.matched) {
				return resolution.source;
			}
		}
		return "";
	}
}
