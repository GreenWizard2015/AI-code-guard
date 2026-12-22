import type { TypeScriptModuleAnalysisAdapterProtocol, TypeScriptModuleImportWithStringSpecifierContract, TypeScriptModuleSpecifierVisitorContract } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleMatchResultAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import { TypeScriptModuleMatchResult } from "src/parser/type_script_ast/type_script_module_match_result";
import ts from "typescript";

/** Responsibilities: _module syntax analysis_, _module declaration analysis_. **/
export class TypeScriptModuleAnalysisAdapter
	implements TypeScriptModuleAnalysisAdapterProtocol
{
	/** Responsibilities: _type alias classification_. **/
	public type_alias_declaration(alias_node: ts.Node): TypeScriptModuleMatchResultAdapterProtocol<ts.TypeAliasDeclaration> {
		if (ts.isTypeAliasDeclaration(alias_node)) {
			return new TypeScriptModuleMatchResult<ts.TypeAliasDeclaration>({
				matched_values: new Map<boolean, ts.TypeAliasDeclaration>([[true, alias_node]]),
			});
		}
		return new TypeScriptModuleMatchResult<ts.TypeAliasDeclaration>({
			matched_values: new Map<boolean, ts.TypeAliasDeclaration>(),
		});
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public string_specifier_import(
		import_node: ts.Node,
	): TypeScriptModuleMatchResultAdapterProtocol<TypeScriptModuleImportWithStringSpecifierContract> {
		if (!ts.isImportDeclaration(import_node)) {
			return new TypeScriptModuleMatchResult<TypeScriptModuleImportWithStringSpecifierContract>({
				matched_values: new Map<boolean, TypeScriptModuleImportWithStringSpecifierContract>(),
			});
		}
		if (!ts.isStringLiteral(import_node.moduleSpecifier)) {
			return new TypeScriptModuleMatchResult<TypeScriptModuleImportWithStringSpecifierContract>({
				matched_values: new Map<boolean, TypeScriptModuleImportWithStringSpecifierContract>(),
			});
		}
		const declaration = import_node;
		const module_specifier = import_node.moduleSpecifier;
		const import_reference: TypeScriptModuleImportWithStringSpecifierContract = {
			declaration: () => declaration,
			module_specifier: () => module_specifier,
		};
		return new TypeScriptModuleMatchResult<TypeScriptModuleImportWithStringSpecifierContract>({
			matched_values: new Map<boolean, TypeScriptModuleImportWithStringSpecifierContract>([
				[true, import_reference],
			]),
		});
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public builtin_module_specifier<T>(
		call_node: ts.Node,
		method_name: string,
		visitor: TypeScriptModuleSpecifierVisitorContract<T>,
	): T {
		if (!ts.isCallExpression(call_node)) {
			return visitor.not_found();
		}
		if (!ts.isPropertyAccessExpression(call_node.expression)) {
			return visitor.not_found();
		}
		if (call_node.expression.name.text !== method_name) {
			return visitor.not_found();
		}
		const argument = call_node.arguments.at(0);
		if (argument === undefined) {
			return visitor.not_found();
		}
		if (!ts.isStringLiteral(argument)) {
			return visitor.not_found();
		}
		return visitor.found(argument.text);
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public non_runtime_syntax(syntax_node: ts.Node): boolean {
		if (ts.isFunctionLike(syntax_node)) {
			return true;
		}
		return ts.isTypeNode(syntax_node);
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public declaration_binding_name(identifier: ts.Identifier): boolean {
		const parent = identifier.parent;
		if (ts.isVariableDeclaration(parent)) {
			return parent.name === identifier;
		}
		if (ts.isParameter(parent)) {
			return parent.name === identifier;
		}
		if (ts.isFunctionDeclaration(parent)) {
			return parent.name === identifier;
		}
		return false;
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public property_name_reference(identifier: ts.Identifier): boolean {
		const parent = identifier.parent;
		if (ts.isPropertyAccessExpression(parent)) {
			return parent.name === identifier;
		}
		if (ts.isPropertyAssignment(parent)) {
			return parent.name === identifier;
		}
		return false;
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public module_declaration(declaration_node: ts.Node): boolean {
		if (ts.isImportDeclaration(declaration_node)) {
			return true;
		}
		if (ts.isExportDeclaration(declaration_node)) {
			return true;
		}
		return ts.isImportEqualsDeclaration(declaration_node);
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public type_only_declaration(module_node: ts.Node): boolean {
		if (ts.isImportDeclaration(module_node)) {
			const clause = module_node.importClause;
			if (clause !== undefined) {
				return clause.isTypeOnly;
			}
			return false;
		}
		if (ts.isExportDeclaration(module_node)) {
			return module_node.isTypeOnly;
		}
		if (ts.isImportEqualsDeclaration(module_node)) {
			return module_node.isTypeOnly;
		}
		return false;
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public import_export(import_export_node: ts.Node): boolean {
		if (ts.isImportDeclaration(import_export_node)) {
			return true;
		}
		return ts.isExportDeclaration(import_export_node);
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public type_only_import(import_equals_node: ts.Node): boolean {
		if (!ts.isImportEqualsDeclaration(import_equals_node)) {
			return false;
		}
		return import_equals_node.isTypeOnly;
	}

	/** Responsibilities: _TypeScript module analysis operation_. **/
	public variable_initializer(initializer_node: ts.Node): boolean {
		const parent = initializer_node.parent;
		if (!ts.isVariableDeclaration(parent)) {
			return false;
		}
		return parent.initializer === initializer_node;
	}
}
