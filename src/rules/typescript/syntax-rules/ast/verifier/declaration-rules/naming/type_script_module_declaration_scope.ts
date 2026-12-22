import type {
	TypeScriptAstDeclarationAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import { FoundCallbackValue } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { CallbackValueStateContract } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleDeclarationStatement } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/types";
import type ts from "typescript";

/** Responsibilities: _variable declaration statement lookup_, _module scope classification_. **/
export class TypeScriptModuleDeclarationScope {
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;

	/** Responsibilities: _scope dependency ownership_. **/
	public constructor(declarations: TypeScriptAstDeclarationAdapterDependencies) {
		this._declarations = declarations;
	}

	/** Responsibilities: _module declaration statement lookup_. **/
	public declaration_statement(node: ts.Node): CallbackValueStateContract<TypeScriptModuleDeclarationStatement> {
		if (!this._declarations.members.is_variable_declaration(node)) {
			return new FoundCallbackValue<TypeScriptModuleDeclarationStatement>();
		}
		const declaration_list = node.parent;
		if (!this._declarations.members.is_declaration_list(declaration_list)) {
			return new FoundCallbackValue<TypeScriptModuleDeclarationStatement>();
		}
		const statement = declaration_list.parent;
		if (!this._declarations.members.is_variable_statement(statement)) {
			return new FoundCallbackValue<TypeScriptModuleDeclarationStatement>();
		}
		return new FoundCallbackValue<TypeScriptModuleDeclarationStatement>({ declaration: node, statement });
	}

	/** Responsibilities: _module scope classification_. **/
	public module_scope(statement: ts.VariableStatement): boolean {
		let container: ts.Node = statement.parent;
		while (!this._declarations.named.is_source_file(container)) {
			const is_module_block = this._declarations.named.is_module_block(container);
			const is_module_declaration = this._declarations.named.is_module_declaration(container);
			if (!is_module_block && !is_module_declaration) {
				return false;
			}
			container = container.parent;
		}
		return true;
	}
}
