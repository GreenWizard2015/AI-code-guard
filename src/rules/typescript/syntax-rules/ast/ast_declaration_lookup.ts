import type { AstDeclarationLookupContract } from "src/source_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _AST declaration lookup state_, _type and interface classification_. **/
export class AstDeclarationLookup implements AstDeclarationLookupContract {
	private readonly _declarations: ReadonlyMap<string, ts.Declaration>;
	private readonly _key: string;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _initialization declaration lookup_. **/
	public constructor(
		declarations: ReadonlyMap<string, ts.Declaration>,
		key: string,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._declarations = declarations;
		this._key = key;
		this._typescript = typescript;
	}

	/** Responsibilities: _declaration presence_. **/
	public found(): boolean {
		return this._declarations.has(this._key);
	}

	/** Responsibilities: _declaration value_. **/
	public value(): ts.Declaration {
		const declaration = this._declarations.get(this._key);
		if (declaration === undefined) {
			throw new Error(`AST declaration is unavailable: ${this._key}`);
		}
		return declaration;
	}

	/** Responsibilities: _type alias declaration classification_. **/
	public type_alias(): boolean {
		if (!this.found()) {
			return false;
		}
		return this._typescript.member_declaration.type_alias_declaration(this.value()).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _interface declaration classification_. **/
	public interface(): boolean {
		if (!this.found()) {
			return false;
		}
		return this._typescript.callable_declaration.interface_declaration(this.value()).visit(
			() => true,
			() => false,
		);
	}
}
