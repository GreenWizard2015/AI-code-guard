import { TypeScriptVariableBinding } from "src/linting/type_script_variable_binding";
import type { TypeScriptGlobalCollectionReferenceContract } from "src/rules/typescript/syntax-rules/types";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _collection reference context_, _lexical shadow lookup_. **/
export class TypeScriptGlobalCollectionReference implements TypeScriptGlobalCollectionReferenceContract {
	private readonly _identifier: ts.Identifier;

	/** Responsibilities: _collection reference initialization_. **/
	public constructor(identifier: ts.Identifier) {
		this._identifier = identifier;
	}

	/** Responsibilities: _collection reference name_. **/
	public name(): string {
		return this._identifier.text;
	}

	/** Responsibilities: _function parameter shadowing_. **/
	public parameter_shadowed(): boolean {
		let current: ts.Node = this._identifier;
		while (!ts.isSourceFile(current)) {
			const parent = current.parent;
			if (parent === undefined) {
				return false;
			}
			if (ts.isFunctionLike(parent)) {
				const shadows = parent.parameters.some(
					(parameter) => ts.isIdentifier(parameter.name) && parameter.name.text === this.name(),
				);
				if (shadows) {
					return true;
				}
			}
			current = parent;
		}
		return false;
	}

	/** Responsibilities: _source-file variable binding cache_. **/
	public variable_bindings(
		cache: WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>,
		declaration_index: TypeScriptVariableDeclarationIndexContract,
	): TypeScriptVariableBindingContract {
		const source_file = this._identifier.getSourceFile();
		let bindings = cache.get(source_file);
		if (bindings === undefined) {
			bindings = new TypeScriptVariableBinding(source_file, declaration_index);
			cache.set(source_file, bindings);
		}
		return bindings;
	}

	/** Responsibilities: _variable binding identity_. **/
	public matches_declaration(bindings: TypeScriptVariableBindingContract, expected: ts.VariableDeclaration): boolean {
		return bindings.declaration(this.name(), this._identifier) === expected;
	}
}
