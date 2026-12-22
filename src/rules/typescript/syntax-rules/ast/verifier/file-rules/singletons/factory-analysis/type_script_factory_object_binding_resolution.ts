import type { CallableArraySourceResolver } from "src/analysis_types";
import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryObjectBindingResolutionContract,
	TypeScriptFactoryObjectBindingResolutionOptions,
	TypeScriptFactoryObjectBindingSourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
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
			const is_binding_element = this._typescript.declaration_structure.binding_element(element).visit(() => true, () => false);
			if (!is_binding_element) {
				continue;
			}
			const name_match = this._typescript.syntax.identifier(element.name).visit(
				(name) => ({ matched: true, source_name: name.text }),
				() => ({ matched: false, source_name: "" }),
			);
			if (!name_match.matched || name_match.source_name !== this._name) {
				continue;
			}
			return this._object_binding_sources.property_source({
				initializer: this._initializer,
				property_name: this._expression_names.static_binding_name(element),
			});
		}
		return "";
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
				() => this._typescript.declaration_structure.array_binding_pattern(element.name).visit(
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
			const is_binding_element = this._typescript.declaration_structure.binding_element(element).visit(() => true, () => false);
			if (!is_binding_element) {
				continue;
			}
			const is_identifier = this._typescript.syntax.identifier(element.name).visit(() => true, () => false);
			if (is_identifier) {
				continue;
			}
			return this.nested_binding_source(element);
		}
		return "";
	}
}
