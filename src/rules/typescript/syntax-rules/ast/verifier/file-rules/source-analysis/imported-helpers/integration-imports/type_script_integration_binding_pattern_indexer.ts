import type { IntegrationBindingNamesRequest } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _integration binding name indexing_, _nested pattern traversal_. **/
export class TypeScriptIntegrationBindingPatternIndexer {
	private readonly _names: Map<string, string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _binding index initialization_. **/
	public constructor(names: Map<string, string>, typescript: TypeScriptModuleAdapterDependencies) {
		this._names = names;
		this._typescript = typescript;
	}

	/** Responsibilities: _binding name lookup_. **/
	public append(request: IntegrationBindingNamesRequest): void {
		this._typescript.syntax.identifier(request.name).visit(
			(identifier) => {
				this._names.set(identifier.text, request.specifier);
			},
			() =>
				this._typescript.declaration_structure.object_binding_pattern(request.name).visit(
					(pattern) => this.append_pattern(pattern, request.specifier),
					() =>
						this._typescript.declaration_structure.array_binding_pattern(request.name).visit(
							(pattern) => this.append_pattern(pattern, request.specifier),
							() => undefined,
						),
				),
		);
	}

	/** Responsibilities: _nested binding name collection_. **/
	public append_pattern(pattern: ts.BindingPattern, specifier: string): void {
		for (const element of pattern.elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding_element) => this.append({ name: binding_element.name, specifier }),
				() => undefined,
			);
		}
	}
}
