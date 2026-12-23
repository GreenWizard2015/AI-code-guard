import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleImportAdapterProtocol,
	TypeScriptModuleMatchResultAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _import declarations_, _export declarations_. **/
export class TypeScriptModuleImportAdapter implements TypeScriptModuleImportAdapterProtocol {
	/** Responsibilities: _external module reference classification_. **/
	public external_module_reference(
		reference_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ExternalModuleReference> {
		if (ts.isExternalModuleReference(reference_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ExternalModuleReference>([[true, reference_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ExternalModuleReference>({
			matched_values: new Map<boolean, ts.ExternalModuleReference>(),
		});
	}

	/** Responsibilities: _import declaration classification_. **/
	public import_declaration(import_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.ImportDeclaration> {
		if (ts.isImportDeclaration(import_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ImportDeclaration>([[true, import_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ImportDeclaration>({
			matched_values: new Map<boolean, ts.ImportDeclaration>(),
		});
	}

	/** Responsibilities: _import equals classification_. **/
	public import_equals_declaration(
		import_equals_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.ImportEqualsDeclaration> {
		if (ts.isImportEqualsDeclaration(import_equals_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.ImportEqualsDeclaration>([[true, import_equals_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.ImportEqualsDeclaration>({
			matched_values: new Map<boolean, ts.ImportEqualsDeclaration>(),
		});
	}

	/** Responsibilities: _named import classification_. **/
	public named_imports(imports_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamedImports> {
		if (ts.isNamedImports(imports_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.NamedImports>([[true, imports_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.NamedImports>({ matched_values: new Map<boolean, ts.NamedImports>() });
	}

	/** Responsibilities: _named export classification_. **/
	public named_exports(exports_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamedExports> {
		if (ts.isNamedExports(exports_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.NamedExports>([[true, exports_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.NamedExports>({ matched_values: new Map<boolean, ts.NamedExports>() });
	}

	/** Responsibilities: _namespace import classification_. **/
	public namespace_import(namespace_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.NamespaceImport> {
		if (ts.isNamespaceImport(namespace_node)) {
			return new TypeScriptModuleMatchResult({
				matched_values: new Map<boolean, ts.NamespaceImport>([[true, namespace_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.NamespaceImport>({
			matched_values: new Map<boolean, ts.NamespaceImport>(),
		});
	}
}
