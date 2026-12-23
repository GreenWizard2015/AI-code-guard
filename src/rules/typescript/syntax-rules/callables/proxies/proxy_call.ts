import type { ExpressionNamesContract, ProxyCallContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type { TypeScriptModuleExpressionConstructionAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _forwarding callable detection_, _target expression support_. **/
export class ProxyCall implements ProxyCallContract {
	private readonly _hidden_visibility_kinds: Set<ts.SyntaxKind>;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _construction: TypeScriptModuleExpressionConstructionAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _classification declaration supported callable_. **/
	private is_callable_declaration(node: ts.Node): boolean {
		if (this._callables.is_function_declaration(node)) {
			return true;
		}
		if (!this._callables.is_method_declaration(node)) {
			return false;
		}
		const modifiers = node.modifiers;
		if (modifiers === undefined) {
			return true;
		}
		return !modifiers.some((modifier) => this._hidden_visibility_kinds.has(modifier.kind));
	}

	/** Responsibilities: _collection proxy invocation statement_. **/
	private statement_call(statement: ts.Statement): ts.Node[] {
		if (this._control.is_return_statement(statement)) {
			return this.return_statement_call(statement);
		}
		if (this._control.is_expression_statement(statement)) {
			return this.expression_statement_call(statement);
		}
		return [];
	}

	/** Responsibilities: _collection invocation output directly_. **/
	private return_statement_call(statement: ts.ReturnStatement): ts.Node[] {
		const expression = statement.expression;
		if (expression === undefined) {
			return [];
		}
		const unwrapped_expression = this._expression_names.unwrap_transparent_expression(expression);
		if (this._construction.call_expression(unwrapped_expression)) {
			return [unwrapped_expression];
		}
		if (this._construction.new_expression(unwrapped_expression)) {
			return [unwrapped_expression];
		}
		if (this._expressions.is_property_access(unwrapped_expression)) {
			return [unwrapped_expression];
		}
		return [];
	}

	/** Responsibilities: _collection invocation output expression_. **/
	private expression_statement_call(statement: ts.ExpressionStatement): ts.Node[] {
		const expression = this._expression_names.unwrap_transparent_expression(statement.expression);
		if (this._construction.call_expression(expression)) {
			return [expression];
		}
		if (this._construction.new_expression(expression)) {
			return [expression];
		}
		return [];
	}

	/** Responsibilities: _single statement body candidates_. **/
	private body_call(body: ts.Block): ts.Node[] {
		if (body.statements.length !== 1) {
			return [];
		}
		for (const statement of body.statements) {
			return this.statement_call(statement);
		}
		return [];
	}

	/** Responsibilities: _arrow expression candidate collection_. **/
	private arrow_expression_call(body: ts.Expression): ts.Node[] {
		const expression = this._expression_names.unwrap_transparent_expression(body);
		if (this._construction.call_expression(expression)) {
			return [expression];
		}
		if (this._construction.new_expression(expression)) {
			return [expression];
		}
		if (this._expressions.is_property_access(expression)) {
			return [expression];
		}
		return [];
	}

	/** Responsibilities: _arrow body candidate collection_. **/
	private arrow_call(node: ts.ArrowFunction): ts.Node[] {
		if (this._loops.is_block(node.body)) {
			return this.body_call(node.body);
		}
		return this.arrow_expression_call(node.body);
	}

	/** Responsibilities: _collection proxy invocation function-like_. **/
	private declaration_call(node: ts.FunctionLikeDeclaration): ts.Node[] {
		if (node.body === undefined) {
			return [];
		}
		if (!this._loops.is_block(node.body)) {
			return [];
		}
		return this.body_call(node.body);
	}

	/** Responsibilities: _classification property access owner_. **/
	private supported_property_owner(owner: ts.Expression): boolean {
		if (owner.kind === ts.SyntaxKind.ThisKeyword) {
			return true;
		}
		if (this._expressions.is_property_access(owner)) {
			return true;
		}
		if (!this._expressions.is_identifier(owner)) {
			return false;
		}
		if (owner.text[0] === "_") {
			return false;
		}
		return owner.text !== owner.text.toUpperCase();
	}

	/** Responsibilities: _collection proxy invocation nodes_. **/
	/** Responsibilities: _proxy state_. **/
	public constructor(expression_names: ExpressionNamesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._hidden_visibility_kinds = new Set([ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword]);
		this._expression_names = expression_names;
		this._callables = ast_adapters.declarations.callables;
		this._construction = ast_adapters.typescript.expression_construction;
		this._expressions = ast_adapters.expressions.shape;
		this._control = ast_adapters.statements.control;
		this._loops = ast_adapters.statements.loops;
	}

	/** Responsibilities: _proxy invocation collection_. **/
	public proxy_call(node: ts.Node): ts.Node[] {
		if (this._callables.is_arrow_function(node)) {
			return this.arrow_call(node);
		}
		if (this._callables.is_function_expression(node)) {
			return this.body_call(node.body);
		}
		if (this._callables.is_function_declaration(node)) {
			return this.declaration_call(node);
		}
		if (!this._callables.is_method_declaration(node)) {
			return [];
		}
		if (!this.is_callable_declaration(node)) {
			return [];
		}
		return this.declaration_call(node);
	}

	/** Responsibilities: _reporting expression proxy target_. **/
	public supports_target_expression(expression: ts.Expression): boolean {
		const target = this._expression_names.unwrap_transparent_expression(expression);
		if (this._expressions.is_identifier(target)) {
			return true;
		}
		if (!this._expressions.is_property_access(target)) {
			return false;
		}
		return this.supported_property_owner(target.expression);
	}
}
