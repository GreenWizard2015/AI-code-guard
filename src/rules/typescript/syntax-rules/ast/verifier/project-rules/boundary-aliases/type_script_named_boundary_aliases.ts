import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptModuleResolverContract } from "src/type_script_module_protocols";
import type { AstReferenceAlias } from "src/types";
import type ts from "typescript";

/** Responsibilities: _named import alias mapping_, _binding support detection_. **/
export class TypeScriptNamedBoundaryAliases {
	private readonly _resolver: TypeScriptModuleResolverContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _named boundary alias element_. **/
	private append_element(aliases: AstReferenceAlias[], element: ts.ImportSpecifier, module_path: string): void {
		let imported_name = element.name.text;
		if (element.propertyName !== undefined) {
			imported_name = element.propertyName.text;
		}
		const resolved = this._resolver.resolve({ file: module_path, name: imported_name });
		if (resolved.name.length > 0 && resolved.name !== element.name.text) {
			aliases.push({ name: element.name.text, target: resolved.name });
		}
	}

	/** Responsibilities: _named alias collector initialization_. **/
	public constructor(resolver: TypeScriptModuleResolverContract, module_bindings: ModuleBindingAdapterProtocol) {
		this._resolver = resolver;
		this._module_bindings = module_bindings;
	}

	/** Responsibilities: _named import applicability_. **/
	public supports(bindings: ts.ImportClause): boolean {
		if (bindings.namedBindings === undefined) {
			return false;
		}
		return this._module_bindings.is_named_imports(bindings.namedBindings);
	}

	/** Responsibilities: _named alias addition_. **/
	public append(aliases: AstReferenceAlias[], bindings: ts.ImportClause, module_path: string): void {
		if (!this.supports(bindings)) {
			return;
		}
		const named_bindings = bindings.namedBindings;
		if (named_bindings === undefined) {
			return;
		}
		if (!this._module_bindings.is_named_imports(named_bindings)) {
			return;
		}
		for (const element of named_bindings.elements) {
			this.append_element(aliases, element, module_path);
		}
	}
}
