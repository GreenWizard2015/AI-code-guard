import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	CallableTypeParameterMatched,
	CallableTypeParameterUnmatched,
} from "src/type_script_ast_declaration_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _enum declarations_, _type declarations_, _module declarations_. **/
export class TypeScriptAstNamedDeclarationAdapter implements TypeScriptAstNamedDeclarationAdapterProtocol {
	/** Responsibilities: _TypeScript enum declarations_. **/
	public is_enum_declaration(node: ts.Node): node is ts.EnumDeclaration {
		return ts.isEnumDeclaration(node);
	}

	/** Responsibilities: _TypeScript export assignments_. **/
	public is_export_assignment(node: ts.Node): node is ts.ExportAssignment {
		return ts.isExportAssignment(node);
	}

	/** Responsibilities: _TypeScript export declarations_. **/
	public is_export_declaration(node: ts.Node): node is ts.ExportDeclaration {
		return ts.isExportDeclaration(node);
	}

	/** Responsibilities: _TypeScript interface declarations_. **/
	public is_interface_declaration(node: ts.Node): node is ts.InterfaceDeclaration {
		return ts.isInterfaceDeclaration(node);
	}

	/** Responsibilities: _TypeScript module blocks_. **/
	public is_module_block(node: ts.Node): node is ts.ModuleBlock {
		return ts.isModuleBlock(node);
	}

	/** Responsibilities: _TypeScript module declarations_. **/
	public is_module_declaration(node: ts.Node): node is ts.ModuleDeclaration {
		return ts.isModuleDeclaration(node);
	}

	/** Responsibilities: _TypeScript source files_. **/
	public is_source_file(node: ts.Node): node is ts.SourceFile {
		return ts.isSourceFile(node);
	}

	/** Responsibilities: _TypeScript type alias declarations_. **/
	public is_type_alias(node: ts.Node): node is ts.TypeAliasDeclaration {
		return ts.isTypeAliasDeclaration(node);
	}

	/** Responsibilities: _TypeScript type parameters_. **/
	public type_parameter<TResult>(
		node: ts.Node,
		matched: CallableTypeParameterMatched<TResult>,
		unmatched: CallableTypeParameterUnmatched<TResult>,
	): TResult {
		if (ts.isTypeParameterDeclaration(node)) {
			return matched(node);
		}
		return unmatched();
	}
}
