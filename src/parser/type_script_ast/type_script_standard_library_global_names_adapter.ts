import { UNDEFINED_TYPE_NAME } from "src/constants";
import type { TypeScriptStandardTypesAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import typescript from "typescript";

/** Responsibilities: _ECMAScript declaration parsing_, _base type filtering_. **/
export class TypeScriptStandardLibraryGlobalNamesAdapter implements TypeScriptStandardTypesAdapterProtocol {
	private readonly _names: Set<string>;
	private readonly _runtime_names: Set<string>;
	private readonly _constructor_names: Set<string>;

	/** Responsibilities: _standard library source files_. **/
	private source_files(): readonly string[] {
		const default_library = typescript.getDefaultLibFilePath({ target: typescript.ScriptTarget.Latest });
		const separator = Math.max(default_library.lastIndexOf("/"), default_library.lastIndexOf("\\"));
		const library_directory = default_library.slice(0, separator);
		return typescript.sys.readDirectory(library_directory, [".d.ts"], undefined, ["lib.es*.d.ts"]);
	}

	/** Responsibilities: _standard type declaration name_. **/
	private type_name(type_declaration: typescript.Statement): string {
		if (typescript.isInterfaceDeclaration(type_declaration)) {
			return type_declaration.name.text;
		}
		if (typescript.isTypeAliasDeclaration(type_declaration)) {
			return type_declaration.name.text;
		}
		if (typescript.isClassDeclaration(type_declaration) || typescript.isEnumDeclaration(type_declaration)) {
			if (type_declaration.name !== undefined) {
				return type_declaration.name.text;
			}
		}
		return "";
	}

	/** Responsibilities: _constructor declaration name_. **/
	private constructor_name(variable: typescript.VariableDeclaration): string {
		if (!typescript.isIdentifier(variable.name) || variable.type === undefined) {
			return "";
		}
		if (!typescript.isTypeReferenceNode(variable.type) || !typescript.isIdentifier(variable.type.typeName)) {
			return "";
		}
		const variable_name = variable.name.text;
		if (variable.type.typeName.text === `${variable_name}Constructor`) {
			return variable_name;
		}
		return "";
	}

	/** Responsibilities: _variable declaration name collection_. **/
	private append_variable_declaration(variable: typescript.VariableDeclaration): void {
		if (!typescript.isIdentifier(variable.name)) {
			return;
		}
		const variable_name = variable.name.text;
		this._runtime_names.add(variable_name);
		const constructor_name = this.constructor_name(variable);
		if (constructor_name !== "") {
			this._constructor_names.add(constructor_name);
		}
	}

	/** Responsibilities: _runtime declaration name collection_. **/
	private append_function_declaration(function_declaration: typescript.FunctionDeclaration): void {
		if (function_declaration.name !== undefined) {
			this._runtime_names.add(function_declaration.name.text);
		}
	}

	/** Responsibilities: _module declaration names_. **/
	private append_module_declaration(module_declaration: typescript.ModuleDeclaration): void {
		if (typescript.isIdentifier(module_declaration.name)) {
			this._runtime_names.add(module_declaration.name.text);
		}
	}

	/** Responsibilities: _variable declarations_. **/
	private append_variable_declarations(variable_statement: typescript.VariableStatement): void {
		for (const variable of variable_statement.declarationList.declarations) {
			this.append_variable_declaration(variable);
		}
	}

	/** Responsibilities: _runtime declaration name collection_. **/
	private append_runtime_declaration(runtime_declaration: typescript.Statement): void {
		if (typescript.isFunctionDeclaration(runtime_declaration)) {
			this.append_function_declaration(runtime_declaration);
			return;
		}
		if (typescript.isModuleDeclaration(runtime_declaration)) {
			this.append_module_declaration(runtime_declaration);
			return;
		}
		if (typescript.isVariableStatement(runtime_declaration)) {
			this.append_variable_declarations(runtime_declaration);
		}
	}

	/** Responsibilities: _standard library declaration collection_. **/
	private append_declarations(library_file: string): void {
		const text = typescript.sys.readFile(library_file);
		if (text === undefined) {
			return;
		}
		const library_source = typescript.createSourceFile(library_file, text, typescript.ScriptTarget.Latest, true);
		for (const declaration of library_source.statements) {
			const name = this.type_name(declaration);
			if (name !== "") {
				this._names.add(name);
				continue;
			}
			this.append_runtime_declaration(declaration);
		}
	}

	/** Responsibilities: _standard type filtering_. **/
	private filter_base_types(): void {
		for (const name of this._names) {
			if (this._runtime_names.has(name) && !this._constructor_names.has(name)) {
				this._names.delete(name);
			}
		}
	}

	/** Responsibilities: _standard library binding initialization_. **/
	public constructor() {
		this._names = new Set([UNDEFINED_TYPE_NAME]);
		this._runtime_names = new Set();
		this._constructor_names = new Set();
	}

	/** Responsibilities: _standard type exclusion_. **/
	public excluded_names(): ReadonlySet<string> {
		for (const library_file of this.source_files()) {
			this.append_declarations(library_file);
		}
		this.filter_base_types();
		return this._names;
	}
}
