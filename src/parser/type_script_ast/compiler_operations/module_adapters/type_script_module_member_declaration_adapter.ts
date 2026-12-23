import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import type {
	TypeScriptModuleMatchResultAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _member declarations_, _member signatures_. **/
export class TypeScriptModuleMemberDeclarationAdapter implements TypeScriptModuleMemberDeclarationAdapterProtocol {
	/** Responsibilities: _property declaration matching_. **/
	public property_declaration(
		property_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertyDeclaration> {
		const matched_values = new Map<boolean, ts.PropertyDeclaration>();
		if (ts.isPropertyDeclaration(property_node)) {
			matched_values.set(true, property_node);
		}
		return new TypeScriptModuleMatchResult<ts.PropertyDeclaration>({ matched_values });
	}

	/** Responsibilities: _property signature matching_. **/
	public property_signature(signature_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.PropertySignature> {
		const matched_values = new Map<boolean, ts.PropertySignature>();
		if (ts.isPropertySignature(signature_node)) {
			matched_values.set(true, signature_node);
		}
		return new TypeScriptModuleMatchResult<ts.PropertySignature>({ matched_values });
	}

	/** Responsibilities: _type alias declaration matching_. **/
	public type_alias_declaration(
		alias_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAliasDeclaration> {
		const matched_values = new Map<boolean, ts.TypeAliasDeclaration>();
		if (ts.isTypeAliasDeclaration(alias_node)) {
			matched_values.set(true, alias_node);
		}
		return new TypeScriptModuleMatchResult<ts.TypeAliasDeclaration>({ matched_values });
	}

	/** Responsibilities: _variable declaration matching_. **/
	public variable_declaration(
		declaration_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableDeclaration> {
		const matched_values = new Map<boolean, ts.VariableDeclaration>();
		if (ts.isVariableDeclaration(declaration_node)) {
			matched_values.set(true, declaration_node);
		}
		return new TypeScriptModuleMatchResult<ts.VariableDeclaration>({ matched_values });
	}

	/** Responsibilities: _variable declaration matching_. **/
	public variable_declaration_list(
		list_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableDeclarationList> {
		const matched_values = new Map<boolean, ts.VariableDeclarationList>();
		if (ts.isVariableDeclarationList(list_node)) {
			matched_values.set(true, list_node);
		}
		return new TypeScriptModuleMatchResult<ts.VariableDeclarationList>({ matched_values });
	}

	/** Responsibilities: _variable statement matching_. **/
	public variable_statement(statement_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.VariableStatement> {
		const matched_values = new Map<boolean, ts.VariableStatement>();
		if (ts.isVariableStatement(statement_node)) {
			matched_values.set(true, statement_node);
		}
		return new TypeScriptModuleMatchResult<ts.VariableStatement>({ matched_values });
	}
}
