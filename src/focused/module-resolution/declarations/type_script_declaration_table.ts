import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptDirectDeclarationQuery,
	TypeScriptExportedSymbolQuery,
	TypeScriptModuleSymbolReference,
} from "src/type_script_module_protocols";
import type {
	TypeScriptDeclarationsContract,
	TypeScriptExportLinksContract,
	TypeScriptModuleExportScopeContract,
} from "src/type_script_module_protocols";
import type { TypeScriptDeclarationLookup } from "src/type_script_module_protocols";
import type { TypeScriptDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _direct export resolution_, _default export resolution_. **/
export class TypeScriptDeclarationTable implements TypeScriptDeclarationsContract {
	private readonly _index: TypeScriptDeclarationIndexContract;
	private readonly _links: TypeScriptExportLinksContract;
	private readonly _recursive_resolver: TypeScriptModuleExportScopeContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _named contract reference_. **/
	private contract_reference(file: string, contract_statement: ts.Statement): TypeScriptModuleSymbolReference {
		const interface_reference = this._typescript.callable_declaration.interface_declaration(contract_statement).visit(
			(declaration) => ({ file, name: declaration.name.text }),
			() => ({ file: "", name: "" }),
		);
		if (interface_reference.file.length > 0) {
			return interface_reference;
		}
		const alias_reference = this._typescript.member_declaration.type_alias_declaration(contract_statement).visit(
			(declaration) => ({ file, name: declaration.name.text }),
			() => ({ file: "", name: "" }),
		);
		if (alias_reference.file.length > 0) {
			return alias_reference;
		}
		return this._typescript.declaration_structure.enum_declaration(contract_statement).visit(
			(declaration) => ({ file, name: declaration.name.text }),
			() => ({ file: "", name: "" }),
		);
	}

	/** Responsibilities: _class declaration name_. **/
	private class_declaration_name(class_statement: ts.Statement): string {
		return this._typescript.declaration_structure.class_declaration(class_statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return "default";
				}
				return declaration.name.text;
			},
			() => "",
		);
	}

	/** Responsibilities: _function declaration name_. **/
	private function_declaration_name(function_statement: ts.Statement): string {
		return this._typescript.callable_declaration.function_declaration(function_statement).visit(
			(declaration) => {
				if (declaration.name === undefined) {
					return "default";
				}
				return declaration.name.text;
			},
			() => "",
		);
	}

	/** Responsibilities: _named declaration export identity_. **/
	private named_declaration(file: string, declaration_statement: ts.Statement): TypeScriptModuleSymbolReference {
		const class_name = this.class_declaration_name(declaration_statement);
		if (class_name.length > 0) {
			return { file, name: class_name };
		}
		const callable_name = this.function_declaration_name(declaration_statement);
		if (callable_name.length > 0) {
			return { file, name: callable_name };
		}
		return this.contract_reference(file, declaration_statement);
	}

	/** Responsibilities: _local export precedence_. **/
	private local_export(lookup: TypeScriptDeclarationLookup, visited: Set<string>): TypeScriptModuleSymbolReference {
		for (const statement of this._index.declarations_for(lookup.source_file, lookup.name)) {
			if (!this._index.modifier_present(statement, ts.SyntaxKind.ExportKeyword)) {
				continue;
			}
			if (lookup.file.length > 0) {
				return { file: lookup.file, name: lookup.name };
			}
			break;
		}
		if (lookup.name !== "default") {
			return { file: "", name: "" };
		}
		return this.default_local_export(lookup, visited);
	}

	/** Responsibilities: _default local export lookup_. **/
	private default_local_export(
		lookup: TypeScriptDeclarationLookup,
		visited: Set<string>,
	): TypeScriptModuleSymbolReference {
		for (const statement of this._index.default_declarations(lookup.source_file)) {
			const declaration = this.named_declaration(lookup.file, statement);
			if (declaration.file.length > 0) {
				return declaration;
			}
		}
		for (const assignment of this._index.export_assignments(lookup.source_file)) {
			return this._typescript.syntax.identifier(assignment.expression).visit(
				(identifier) => {
					const reference = { file: lookup.file, name: identifier.text };
					return this._recursive_resolver.local_symbol({ reference, source_file: lookup.source_file, visited });
				},
				() => ({ file: lookup.file, name: "default" }),
			);
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _declaration table configuration_. **/
	public constructor(
		index: TypeScriptDeclarationIndexContract,
		links: TypeScriptExportLinksContract,
		recursive_resolver: TypeScriptModuleExportScopeContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._index = index;
		this._links = links;
		this._recursive_resolver = recursive_resolver;
		this._typescript = typescript;
	}

	/** Responsibilities: _direct declaration resolution_. **/
	public direct_declaration(query: TypeScriptDirectDeclarationQuery): TypeScriptModuleSymbolReference {
		const { declaration, require_export } = query;
		for (const statement of this._index.declarations_for(declaration.source_file, declaration.name)) {
			if (require_export) {
				const exported = this._index.modifier_present(statement, ts.SyntaxKind.ExportKeyword);
				if (!exported) {
					continue;
				}
			}
			return { file: declaration.file, name: declaration.name };
		}
		return { file: "", name: "" };
	}

	/** Responsibilities: _complete exported symbol selection_. **/
	public exported_symbol(query: TypeScriptExportedSymbolQuery): TypeScriptModuleSymbolReference {
		const { declaration, visited } = query;
		const local = this.local_export(declaration, visited);
		if (local.file.length > 0) {
			return local;
		}
		return this._links.exported_target(declaration.file, declaration.source_file, declaration.name, visited);
	}
}
