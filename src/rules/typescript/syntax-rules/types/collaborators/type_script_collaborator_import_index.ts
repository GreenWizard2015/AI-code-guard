import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptCollaboratorImportQuery } from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type { TypeScriptCollaboratorImportIndexContract } from "src/rules/typescript_syntax_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionLiteralAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _collaborator import indexing_, _contract identity resolution_. **/
export class TypeScriptCollaboratorImportIndex implements TypeScriptCollaboratorImportIndexContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _module_resolver: TypeScriptModuleExportsContract;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _imported symbol identity_. **/
	private imported_element_name(element: ts.ImportSpecifier): string {
		if (element.propertyName === undefined) {
			return element.name.text;
		}
		return element.propertyName.text;
	}

	/** Responsibilities: _named import element lookup_. **/
	private named_import_elements(import_declaration: ts.ImportDeclaration): readonly ts.ImportSpecifier[] {
		if (!this._expression_literals.is_string_literal(import_declaration.moduleSpecifier)) {
			return [];
		}
		const clause = import_declaration.importClause;
		if (clause === undefined || clause.namedBindings === undefined) {
			return [];
		}
		if (!this._module_bindings.is_named_imports(clause.namedBindings)) {
			return [];
		}
		return clause.namedBindings.elements;
	}

	/** Responsibilities: _imported binding name resolution_. **/
	private imported_name(query: TypeScriptCollaboratorImportQuery): string {
		for (const element of this.named_import_elements(query.declaration)) {
			if (element.name.text === query.local_alias) {
				return this.imported_element_name(element);
			}
		}
		return "";
	}

	/** Responsibilities: _contract module import resolution_. **/
	private contract_import(query: TypeScriptCollaboratorImportQuery): string {
		const imported_name = this.imported_name(query);
		if (imported_name.length === 0) {
			return "";
		}
		if (!this._expression_literals.is_string_literal(query.declaration.moduleSpecifier)) {
			return "";
		}
		const module_file = this._module_resolver.module_symbol(
			this._source_file.fileName,
			query.declaration.moduleSpecifier.text,
		);
		const resolved = this._module_resolver.resolve({ file: module_file, name: imported_name });
		return `${resolved.file}\u0000${resolved.name}`;
	}

	/** Responsibilities: _contract import dependencies_. **/
	public constructor(
		source_file: ts.SourceFile,
		module_resolver: TypeScriptModuleExportsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._module_resolver = module_resolver;
		this._expression_literals = ast_adapters.expressions.literals;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
	}

	/** Responsibilities: _source contract lookup_. **/
	public contract(local_contract_alias: string): string {
		for (const statement of this._source_file.statements) {
			if (!this._module_bindings.is_import_declaration(statement)) {
				continue;
			}
			const contract = this.contract_import({
				declaration: statement,
				local_alias: local_contract_alias,
			});
			if (contract.length > 0) {
				return contract;
			}
		}
		return "";
	}
}
