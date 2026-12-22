import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { AstReferenceAlias, NamedLine } from "src/types";
import ts from "typescript";

/** Responsibilities: _declaration name extraction_, _imported type alias collection_. **/
export class TypeScriptTypeDeclarations {
	private readonly _source_file: ts.SourceFile;
	private readonly _class_like_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;

	/** Responsibilities: _resolution type alias interface_. **/
	private type_declaration_name(node: ts.Node): string {
		if (this._class_like_declarations.is_class_like(node)) {
			if (node.name === undefined) {
				return "";
			}
			return node.name.text;
		}
		if (this._named_declarations.is_interface_declaration(node)) {
			return node.name.text;
		}
		if (this._named_declarations.is_type_alias(node)) {
			return node.name.text;
		}
		if (this._named_declarations.is_enum_declaration(node)) {
			return node.name.text;
		}
		return "";
	}

	/** Responsibilities: _normalization import specifier reference_. **/
	private reference_alias(element: ts.ImportSpecifier): AstReferenceAlias[] {
		if (element.propertyName === undefined) {
			return [];
		}
		return [{ name: element.name.text, target: element.propertyName.text }];
	}

	/** Responsibilities: _collection import declaration aliases_. **/
	private statement_reference_aliases(statement: ts.Statement): AstReferenceAlias[] {
		if (!this._module_bindings.is_import_declaration(statement)) {
			return [];
		}
		const import_clause = statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (bindings === undefined) {
			return [];
		}
		if (bindings.kind !== ts.SyntaxKind.NamedImports) {
			return [];
		}
		return bindings.elements.flatMap((element: ts.ImportSpecifier) => this.reference_alias(element));
	}

	/** Responsibilities: _extraction normalization declaration lines_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._class_like_declarations = ast_adapters.declarations.callables;
		this._named_declarations = ast_adapters.declarations.named;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
	}
	/** Responsibilities: _public operation_. **/
	public declaration_for(node: ts.Node): NamedLine[] {
		const declaration_source = this._source_file;
		const name = this.type_declaration_name(node);
		if (!name) {
			return [];
		}
		return [
			{
				name,
				line: declaration_source.getLineAndCharacterOfPosition(node.getStart(declaration_source)).line,
			},
		];
	}

	/** Responsibilities: _collection imported reference aliases_. **/
	public collect_reference_aliases(): AstReferenceAlias[] {
		const declaration_source = this._source_file;
		const aliases: AstReferenceAlias[] = [];
		for (const statement of declaration_source.statements) {
			aliases.push(...this.statement_reference_aliases(statement));
		}
		return aliases;
	}
}
