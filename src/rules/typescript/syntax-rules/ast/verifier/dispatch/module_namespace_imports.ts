import type { SourceFileStringSetCache } from "src/source_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ModuleNamespaceImportsContract } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _module namespace imports_, _module dependency lookup_. **/
export class ModuleNamespaceImports implements ModuleNamespaceImportsContract {
	private readonly _names_by_source: SourceFileStringSetCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _namespace import name_. **/
	private namespace_import_name(statement: ts.ImportDeclaration): string {
		const clause = statement.importClause;
		if (clause === undefined || clause.isTypeOnly) {
			return "";
		}
		const bindings = clause.namedBindings;
		if (bindings === undefined) {
			return "";
		}
		return this._typescript.module_import.namespace_import(bindings).visit(
			(namespace_import) => namespace_import.name.text,
			() => "",
		);
	}

	/** Responsibilities: _CommonJS import-equals name_. **/
	private import_equals_name(candidate: ts.Statement): string {
		return this._typescript.module_import.import_equals_declaration(candidate).visit(
			(import_equals) => {
				if (import_equals.isTypeOnly) {
					return "";
				}
				return this._typescript.module_import.external_module_reference(import_equals.moduleReference).visit(
					() => import_equals.name.text,
					() => "",
				);
			},
			() => "",
		);
	}

	/** Responsibilities: _namespace import index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._names_by_source = new WeakMap<ts.SourceFile, ReadonlySet<string>>();
		this._typescript = typescript;
	}

	/** Responsibilities: _source namespace import names_. **/
	public names(source_file: ts.SourceFile): ReadonlySet<string> {
		const cached = this._names_by_source.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const names = new Set<string>();
		for (const statement of source_file.statements) {
			const name = this._typescript.module_import.import_declaration(statement).visit(
				(import_declaration) => this.namespace_import_name(import_declaration),
				() => this.import_equals_name(statement),
			);
			if (name.length > 0) {
				names.add(name);
			}
		}
		this._names_by_source.set(source_file, names);
		return names;
	}

	/** Responsibilities: _module dependency detection_. **/
	public dependency(candidate: ts.NewExpression): boolean {
		if (candidate.arguments === undefined) {
			return false;
		}
		const names = this.names(candidate.getSourceFile());
		return candidate.arguments.some((argument) =>
			this._typescript.syntax.identifier(argument).visit(
				(identifier) => names.has(identifier.text),
				() => false,
			),
		);
	}
}
