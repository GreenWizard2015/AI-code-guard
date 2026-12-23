import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptDeclarationDefinitionContract } from "src/type_script_module_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _declaration names_, _declaration kind_. **/
export class TypeScriptDeclarationDefinition implements TypeScriptDeclarationDefinitionContract {
	private readonly _statement: ts.Statement;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable declaration names_. **/
	private callable_names(): readonly string[] {
		const class_names = this._typescript.declaration_structure.class_declaration(this._statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return [];
				}
				return [declaration.name.text];
			},
			() => [],
		);
		if (class_names.length > 0) {
			return class_names;
		}
		return this._typescript.callable_declaration.function_declaration(this._statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return [];
				}
				return [declaration.name.text];
			},
			() => [],
		);
	}

	/** Responsibilities: _contract declaration names_. **/
	private contract_name(): string {
		const interface_name = this._typescript.callable_declaration.interface_declaration(this._statement).visit(
			(declaration) => declaration.name.text,
			() => "",
		);
		if (interface_name !== "") {
			return interface_name;
		}
		const alias_name = this._typescript.member_declaration.type_alias_declaration(this._statement).visit(
			(declaration) => declaration.name.text,
			() => "",
		);
		if (alias_name !== "") {
			return alias_name;
		}
		return this._typescript.declaration_structure.enum_declaration(this._statement).visit(
			(declaration) => declaration.name.text,
			() => "",
		);
	}

	/** Responsibilities: _variable declaration names_. **/
	private variable_names(): readonly string[] {
		return this._typescript.member_declaration.variable_statement(this._statement).visit(
			(statement) => {
				const names: string[] = [];
				for (const declaration of statement.declarationList.declarations) {
					this._typescript.syntax.identifier(declaration.name).visit(
						(name) => {
							names.push(name.text);
							return true;
						},
						() => false,
					);
				}
				return names;
			},
			() => [],
		);
	}

	/** Responsibilities: _declaration kind matching_. **/
	private named_kind(
		declared_name: string,
		expected_name: string,
		kind: ResolvedTypeScriptDeclarationKind,
	): ResolvedTypeScriptDeclarationKind {
		if (declared_name !== expected_name) {
			return ResolvedTypeScriptDeclarationKind.Other;
		}
		return kind;
	}

	/** Responsibilities: _contract symbol kind_. **/
	private contract_kind(contract_name: string): ResolvedTypeScriptDeclarationKind {
		const declared_contract_name = this.contract_name();
		if (declared_contract_name === "") {
			return ResolvedTypeScriptDeclarationKind.Other;
		}
		return this.named_kind(declared_contract_name, contract_name, ResolvedTypeScriptDeclarationKind.Contract);
	}

	/** Responsibilities: _callable declaration kind_. **/
	private callable_declaration_kind(callable_name: string): ResolvedTypeScriptDeclarationKind {
		const class_kind = this._typescript.declaration_structure.class_declaration(this._statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return ResolvedTypeScriptDeclarationKind.Other;
				}
				return this.named_kind(declaration.name.text, callable_name, ResolvedTypeScriptDeclarationKind.Class);
			},
			() => ResolvedTypeScriptDeclarationKind.Other,
		);
		if (class_kind !== ResolvedTypeScriptDeclarationKind.Other) {
			return class_kind;
		}
		return this._typescript.callable_declaration.function_declaration(this._statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return ResolvedTypeScriptDeclarationKind.Other;
				}
				return this.named_kind(declaration.name.text, callable_name, ResolvedTypeScriptDeclarationKind.Function);
			},
			() => ResolvedTypeScriptDeclarationKind.Other,
		);
	}

	/** Responsibilities: _callable variable initializer kind_. **/
	private callable_initializer(initializer: ts.Expression): boolean {
		const arrow_function = this._typescript.expression_construction.arrow_function(initializer).visit(
			() => true,
			() => false,
		);
		if (arrow_function) {
			return true;
		}
		return this._typescript.callable_declaration.function_expression(initializer).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _variable declaration symbol kind_. **/
	private variable_declaration_kind(
		declaration: ts.VariableDeclaration,
		variable_name: string,
	): ResolvedTypeScriptDeclarationKind {
		return this._typescript.syntax.identifier(declaration.name).visit(
			(name) => {
				if (name.text !== variable_name) {
					return ResolvedTypeScriptDeclarationKind.Other;
				}
				const initializer = declaration.initializer;
				if (initializer === undefined || !this.callable_initializer(initializer)) {
					return ResolvedTypeScriptDeclarationKind.Other;
				}
				return ResolvedTypeScriptDeclarationKind.Function;
			},
			() => ResolvedTypeScriptDeclarationKind.Other,
		);
	}

	/** Responsibilities: _callable variable symbol kind_. **/
	private variable_kind(variable_name: string): ResolvedTypeScriptDeclarationKind {
		return this._typescript.member_declaration.variable_statement(this._statement).visit(
			(statement) => {
				for (const declaration of statement.declarationList.declarations) {
					const kind = this.variable_declaration_kind(declaration, variable_name);
					if (kind !== ResolvedTypeScriptDeclarationKind.Other) {
						return kind;
					}
				}
				return ResolvedTypeScriptDeclarationKind.Other;
			},
			() => ResolvedTypeScriptDeclarationKind.Other,
		);
	}

	/** Responsibilities: _declaration identity_. **/
	public constructor(statement: ts.Statement, typescript: TypeScriptModuleAdapterDependencies) {
		this._statement = statement;
		this._typescript = typescript;
	}

	/** Responsibilities: _declared symbol names_. **/
	public names(): readonly string[] {
		const callables = this.callable_names();
		if (callables.length > 0) {
			return callables;
		}
		const contract_name = this.contract_name();
		if (contract_name !== "") {
			return [contract_name];
		}
		return this.variable_names();
	}

	/** Responsibilities: _symbol kind classification_. **/
	public kind(symbol_name: string): ResolvedTypeScriptDeclarationKind {
		const contract_kind = this.contract_kind(symbol_name);
		if (contract_kind !== ResolvedTypeScriptDeclarationKind.Other) {
			return contract_kind;
		}
		const callable_kind = this.callable_declaration_kind(symbol_name);
		if (callable_kind !== ResolvedTypeScriptDeclarationKind.Other) {
			return callable_kind;
		}
		return this.variable_kind(symbol_name);
	}
}
