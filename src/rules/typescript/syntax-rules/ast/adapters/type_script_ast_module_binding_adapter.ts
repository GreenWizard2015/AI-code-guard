import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import ts from "typescript";

/** Responsibilities: _import binding classification_, _export binding classification_. **/
export class TypeScriptAstModuleBindingAdapter implements ModuleBindingAdapterProtocol {
	/** Responsibilities: _dynamic import call detection_. **/
	public dynamic_import_call(call_candidate: ts.Node): boolean {
		return ts.isCallExpression(call_candidate) && call_candidate.expression.kind === ts.SyntaxKind.ImportKeyword;
	}

	/** Responsibilities: _export declaration detection_. **/
	public is_export_declaration(node: ts.Node): node is ts.ExportDeclaration {
		return ts.isExportDeclaration(node);
	}

	/** Responsibilities: _import clause detection_. **/
	public is_import_clause(node: ts.Node): node is ts.ImportClause {
		return ts.isImportClause(node);
	}

	/** Responsibilities: _import declaration detection_. **/
	public is_import_declaration(node: ts.Node): node is ts.ImportDeclaration {
		return ts.isImportDeclaration(node);
	}

	/** Responsibilities: _import-equals declaration classification_. **/
	public import_equals_declaration(import_equals_candidate: ts.Node): boolean {
		return ts.isImportEqualsDeclaration(import_equals_candidate);
	}

	/** Responsibilities: _external module reference detection_. **/
	public external_module_reference(reference_candidate: ts.Node): boolean {
		return ts.isExternalModuleReference(reference_candidate);
	}

	/** Responsibilities: _import specifier detection_. **/
	public is_import_specifier(node: ts.Node): node is ts.ImportSpecifier {
		return ts.isImportSpecifier(node);
	}

	/** Responsibilities: _named export detection_. **/
	public is_named_exports(node: ts.Node): node is ts.NamedExports {
		return ts.isNamedExports(node);
	}

	/** Responsibilities: _named import detection_. **/
	public is_named_imports(node: ts.Node): node is ts.NamedImports {
		return ts.isNamedImports(node);
	}

	/** Responsibilities: _namespace import detection_. **/
	public is_namespace_import(node: ts.Node): node is ts.NamespaceImport {
		return ts.isNamespaceImport(node);
	}
}
