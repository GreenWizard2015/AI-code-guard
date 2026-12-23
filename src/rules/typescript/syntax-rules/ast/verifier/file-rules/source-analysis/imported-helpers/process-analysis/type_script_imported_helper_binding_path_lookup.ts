import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _lexical binding path resolution_, _binding presence analysis_. **/
export class TypeScriptImportedHelperBindingPathLookup {
	private readonly _expected_name: string;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _binding element path lookup_. **/
	private binding_element_path(
		pattern: ts.BindingPattern,
		element: ts.BindingElement,
		index: number,
	): ProcessAnalysisResultContract<readonly string[]> {
		const nested_path = this.path_for_binding(element.name);
		return nested_path.flat_map((path) => {
			return this._typescript.declaration_structure.object_binding_pattern(pattern).visit(
				() => this.object_binding_path(element, path),
				() =>
					this._typescript.declaration_structure.array_binding_pattern(pattern).visit(
						() => new FoundProcessAnalysisResult([String(index), ...path]),
						() => new MissingProcessAnalysisResult(),
					),
			);
		});
	}

	/** Responsibilities: _object binding element path_. **/
	private object_binding_path(
		element: ts.BindingElement,
		path: readonly string[],
	): ProcessAnalysisResultContract<readonly string[]> {
		const property_name = element.propertyName;
		if (property_name === undefined) {
			return this._typescript.syntax.identifier(element.name).visit(
				(name) => new FoundProcessAnalysisResult([name.text, ...path]),
				() => new MissingProcessAnalysisResult(),
			);
		}
		return this._typescript.syntax.identifier(property_name).visit(
			(identifier) => new FoundProcessAnalysisResult([identifier.text, ...path]),
			() =>
				this._typescript.syntax.string_literal(property_name).visit(
					(string_literal) => new FoundProcessAnalysisResult([string_literal.text, ...path]),
					() =>
						this._typescript.syntax.numeric_literal(property_name).visit(
							(numeric_literal) => new FoundProcessAnalysisResult([numeric_literal.text, ...path]),
							() => new MissingProcessAnalysisResult(),
						),
				),
		);
	}

	/** Responsibilities: _binding pattern path search_. **/
	private path_in_pattern(pattern: ts.BindingPattern): ProcessAnalysisResultContract<readonly string[]> {
		for (const [index, element] of pattern.elements.entries()) {
			const result = this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.binding_element_path(pattern, binding_element, index),
				() => new MissingProcessAnalysisResult<readonly string[]>(),
			);
			let found = false;
			result.visit(
				() => undefined,
				() => {
					found = true;
				},
			);
			if (found) {
				return result;
			}
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _binding path lookup initialization_. **/
	public constructor(expected_name: string, typescript: TypeScriptModuleAdapterDependencies) {
		this._expected_name = expected_name;
		this._typescript = typescript;
	}

	/** Responsibilities: _destructured binding path_. **/
	public path_for_binding(name: ts.BindingName): ProcessAnalysisResultContract<readonly string[]> {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => {
				if (identifier.text === this._expected_name) {
					return new FoundProcessAnalysisResult<readonly string[]>([]);
				}
				return new MissingProcessAnalysisResult<readonly string[]>();
			},
			() =>
				this._typescript.declaration_structure.object_binding_pattern(name).visit(
					(pattern) => this.path_in_pattern(pattern),
					() =>
						this._typescript.declaration_structure.array_binding_pattern(name).visit(
							(pattern) => this.path_in_pattern(pattern),
							() => new MissingProcessAnalysisResult<readonly string[]>(),
						),
				),
		);
	}

	/** Responsibilities: _binding presence query_. **/
	public contains_binding(name: ts.BindingName): boolean {
		return this.path_for_binding(name).visit(
			() => false,
			() => true,
		);
	}
}
