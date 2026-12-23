import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryObjectBindingSourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptFactoryArraySourcesContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptFactoryArraySourceCandidateOptions } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _array source candidate identity_, _candidate source resolution_. **/
export class TypeScriptFactoryArraySourceCandidate {
	private readonly _element: ts.Node;
	private readonly _value: ts.Expression;
	private readonly _name: string;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _object_bindings: TypeScriptFactoryObjectBindingSourcesContract;
	private readonly _array_sources: TypeScriptFactoryArraySourcesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested array source lookup_. **/
	private nested_source(binding: ts.ArrayBindingPattern): string {
		const source = this._expression_names.unwrap_transparent_expression(this._value);
		return this._typescript.expression_construction.array_literal_expression(source).visit(
			(literal) => this.binding_source(binding, this._array_sources.elements(literal)),
			() => "",
		);
	}

	/** Responsibilities: _object binding source lookup_. **/
	private object_binding_source(binding: ts.ObjectBindingPattern): string {
		let result = "";
		this._object_sources.append(this._value, (initializer) => {
			result = this._object_bindings.source(
				initializer,
				binding,
				this._name,
				(nested_binding, nested_value, nested_name) => {
					const candidate = new TypeScriptFactoryArraySourceCandidate({
						element: nested_binding,
						value: nested_value,
						name: nested_name,
						expression_names: this._expression_names,
						object_sources: this._object_sources,
						object_bindings: this._object_bindings,
						array_sources: this._array_sources,
						typescript: this._typescript,
					});
					return candidate.source();
				},
			);
		});
		return result;
	}

	/** Responsibilities: _binding element source lookup_. **/
	private binding_element_source(): string {
		return this._typescript.declaration_structure.binding_element(this._element).visit(
			(binding_element) =>
				this._typescript.declaration_structure.array_binding_pattern(binding_element.name).visit(
					(binding) => this.nested_source(binding),
					() =>
						this._typescript.declaration_structure.object_binding_pattern(binding_element.name).visit(
							(binding) => this.object_binding_source(binding),
							() => this.direct_source(),
						),
				),
			() => "",
		);
	}

	/** Responsibilities: _direct identifier source lookup_. **/
	private direct_source(): string {
		if (!this.matches_target()) {
			return "";
		}
		return this._typescript.declaration_structure.binding_element(this._element).visit(
			(binding_element) =>
				this._typescript.syntax.identifier(binding_element.name).visit(
					() => {
						const source = this._expression_names.unwrap_transparent_expression(this._value);
						return this._typescript.syntax.identifier(source).visit(
							(identifier) => identifier.text,
							() => "",
						);
					},
					() => "",
				),
			() => "",
		);
	}

	/** Responsibilities: _nested array candidate lookup_. **/
	private candidate_source(element: ts.ArrayBindingElement, value: ts.Expression): string {
		const candidate = new TypeScriptFactoryArraySourceCandidate({
			element,
			value,
			name: this._name,
			expression_names: this._expression_names,
			object_sources: this._object_sources,
			object_bindings: this._object_bindings,
			array_sources: this._array_sources,
			typescript: this._typescript,
		});
		return candidate.source();
	}

	/** Responsibilities: _nested array source search_. **/
	private binding_source(binding: ts.ArrayBindingPattern, values: readonly ts.Expression[]): string {
		for (const [index, element] of binding.elements.entries()) {
			const value = values.at(index);
			if (element === undefined) {
				continue;
			}
			if (value === undefined) {
				continue;
			}
			const source = this.candidate_source(element, value);
			if (source !== "") {
				return source;
			}
		}
		return "";
	}

	/** Responsibilities: _array candidate context setup_. **/
	public constructor(options: TypeScriptFactoryArraySourceCandidateOptions) {
		this._element = options.element;
		this._value = options.value;
		this._name = options.name;
		this._expression_names = options.expression_names;
		this._object_sources = options.object_sources;
		this._object_bindings = options.object_bindings;
		this._array_sources = options.array_sources;
		this._typescript = options.typescript;
	}

	/** Responsibilities: _candidate name matching_. **/
	public matches_target(): boolean {
		return this._typescript.declaration_structure.binding_element(this._element).visit(
			(binding_element) =>
				this._typescript.syntax.identifier(binding_element.name).visit(
					(name) => name.text === this._name,
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _array source candidate resolution_. **/
	public source(): string {
		return this._typescript.declaration_structure.array_binding_pattern(this._element).visit(
			(binding) => this.nested_source(binding),
			() =>
				this._typescript.declaration_structure.binding_element(this._element).visit(
					() => this.binding_element_source(),
					() => "",
				),
		);
	}
}
