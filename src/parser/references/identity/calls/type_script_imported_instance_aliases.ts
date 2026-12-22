import type { SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import { TypeScriptModuleExports as TypeScriptSourceExports } from "src/parser/analysis/module-resolution/type_script_module_exports";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptModuleExportLookupContract } from "src/type_script_module_protocols";
import type { ModulePathResolverContract } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _imported instance owner resolution_, _import alias collection_. **/
export class TypeScriptImportedInstanceAliases {
	private readonly _module_exports: ModulePathResolverContract;
	private readonly _source_exports: TypeScriptModuleExportLookupContract;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _resolution import source absolute_. **/
	private imported_file_path(importer_source: ts.SourceFile, import_declaration: ts.Statement): string {
		if (!this._module_bindings.is_import_declaration(import_declaration)) {
			return "";
		}
		if (!this._expression_literals.is_string_literal(import_declaration.moduleSpecifier)) {
			return "";
		}
		const file = this._module_exports.module_symbol(importer_source.fileName, import_declaration.moduleSpecifier.text);
		if (file !== undefined) {
			return file;
		}
		return "";
	}

	/** Responsibilities: _extraction named import bindings_. **/
	private imported_named_bindings(import_statement: ts.Statement): ts.NamedImports[] {
		if (!this._module_bindings.is_import_declaration(import_statement)) {
			return [];
		}
		const import_clause = import_statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		const bindings = import_clause.namedBindings;
		if (bindings === undefined || !this._module_bindings.is_named_imports(bindings)) {
			return [];
		}
		return [bindings];
	}

	/** Responsibilities: _aliases imported instance addition_. **/
	private add_imported_bindings(
		bindings: ts.NamedImports,
		imported_file: string,
		instances: Map<string, string>,
	): void {
		for (const element of bindings.elements) {
			const owner = this.exported_instance_owner(imported_file, this.imported_binding_name(element));
			if (owner) {
				instances.set(element.name.text, owner);
			}
		}
	}

	/** Responsibilities: _resolution local name import_. **/
	private imported_binding_name(element: ts.ImportSpecifier): string {
		if (element.propertyName !== undefined) {
			return element.propertyName.text;
		}
		return element.name.text;
	}

	/** Responsibilities: _resolution owner exported instance_. **/
	private exported_instance_owner(file: string, exported_name: string): string {
		for (const declaration of this._source_exports.resolved_exported_declaration(file, exported_name)) {
			if (this._member_declarations.is_variable_declaration(declaration)) {
				return this.new_instance_owner(declaration);
			}
		}
		return "";
	}

	/** Responsibilities: _resolution class owner construction_. **/
	private new_instance_owner(declaration: ts.VariableDeclaration): string {
		if (declaration.initializer === undefined) {
			return "";
		}
		if (!this._expression_shape.is_new_expression(declaration.initializer)) {
			return "";
		}
		const initializer = declaration.initializer;
		if (!this._expression_shape.is_identifier(initializer.expression)) {
			return "";
		}
		return initializer.expression.text;
	}

	/** Responsibilities: _imported instance resolver initialization_. **/
	public constructor(
		project_root: string,
		source_files: SourceFileResolverContract,
		source_io: ProjectSourceIOContract,
		path_adapter: NodePathAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._expression_literals = ast_adapters.expressions.literals;
		this._expression_shape = ast_adapters.expressions.shape;
		this._member_declarations = ast_adapters.declarations.members;
		const exports_context = new TypeScriptModuleExportsContext({
			project_root,
			source_files,
			filesystem_fallback: false,
			source_io,
			path_adapter,
			typescript: ast_adapters.typescript,
		});
		this._module_exports = exports_context.module_exports();
		this._source_exports = new TypeScriptSourceExports({
			project_root,
			source_files,
			filesystem_fallback: false,
			source_io,
			path_adapter,
			ast_adapters,
		});
	}

	/** Responsibilities: _resolution imported instance addition_. **/
	public add_imported_instances(
		import_source: ts.SourceFile,
		instance_import: ts.Statement,
		instances: Map<string, string>,
	): void {
		const imported_file = this.imported_file_path(import_source, instance_import);
		if (!imported_file) {
			return;
		}
		for (const named_bindings of this.imported_named_bindings(instance_import)) {
			this.add_imported_bindings(named_bindings, imported_file, instances);
		}
	}

	/** Responsibilities: _collection imported instance aliases_. **/
	public imported_instance_aliases(alias_source: ts.SourceFile): Map<string, string> {
		const instances = new Map<string, string>();
		for (const statement of alias_source.statements) {
			this.add_imported_instances(alias_source, statement, instances);
		}
		return instances;
	}
}
