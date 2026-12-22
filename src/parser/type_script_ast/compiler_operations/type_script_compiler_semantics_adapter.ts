import ts from "typescript";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _compiler syntax classification_, _variable and assignment semantics_. **/
export class TypeScriptCompilerSemanticsAdapter implements TypeScriptCompilerSemanticsAdapterProtocol {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _callable classification dependency setup_. **/
	public constructor(callables: TypeScriptAstCallableDeclarationAdapterProtocol) {
		this._callables = callables;
	}

	/** Responsibilities: _async callable classification_. **/
	public async_callable(callable_node: ts.Node): boolean {
		if (!this._callables.is_function_like(callable_node) || !ts.canHaveModifiers(callable_node)) {
			return false;
		}
		const modifiers = ts.getModifiers(callable_node);
		if (modifiers === undefined) {
			return false;
		}
		return modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.AsyncKeyword);
	}

	/** Responsibilities: _constant variable classification_. **/
	public constant_variable_list(declaration_list: ts.VariableDeclarationList): boolean {
		return (declaration_list.flags & ts.NodeFlags.Const) !== 0;
	}

	/** Responsibilities: _function-scoped variable classification_. **/
	public function_scoped(node: ts.VariableDeclarationList): boolean {
		return (node.flags & ts.NodeFlags.BlockScoped) === 0;
	}

	/** Responsibilities: _assignment operator classification_. **/
	public assignment_operator(operator: ts.BinaryOperatorToken): boolean {
		const first_assignment_operator = ts.SyntaxKind.EqualsToken;
		const last_assignment_operator = ts.SyntaxKind.CaretEqualsToken;
		return operator.kind >= first_assignment_operator && operator.kind <= last_assignment_operator;
	}

	/** Responsibilities: _simple assignment classification_. **/
	public simple_assignment_operator(node: ts.BinaryOperatorToken): boolean {
		return node.kind === ts.SyntaxKind.EqualsToken;
	}
}
