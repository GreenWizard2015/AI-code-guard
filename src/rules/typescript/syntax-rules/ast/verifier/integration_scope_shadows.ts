import { IntegrationDeclarationShadows } from "src/rules/typescript/syntax-rules/ast/verifier/integration_declaration_shadows";
import type {
	BlockVariableShadowQuery,
	CallableBodyShadowQuery,
	FunctionScopedDeclarationQuery,
	FunctionVariableShadowQuery,
	ScopeShadowQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/integration_shadow_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _nested scope shadowing_, _import binding scope analysis_. **/
export class IntegrationScopeShadows {
	private readonly _scope: ts.Node;
	private readonly _declarations: IntegrationDeclarationShadows;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _nested declaration boundary_. **/
	private nested_scope_boundary(candidate: ts.Node, body: ts.Block): boolean {
		if (candidate === body) {
			return false;
		}
		if (this._callables.is_function_like(candidate)) {
			return true;
		}
		if (this._callables.is_class_declaration(candidate)) {
			return true;
		}
		return this._callables.is_class_expression(candidate);
	}

	/** Responsibilities: _function scoped variable search_. **/
	private block_variables_shadowed(query: BlockVariableShadowQuery): boolean {
		let found = false;
		const visit = (candidate: ts.Node): void => {
			if (found || this.nested_scope_boundary(candidate, query.body)) {
				return;
			}
			const declaration_query: FunctionScopedDeclarationQuery = {
				candidate,
				variable_name: query.variable_name,
			};
			if (this._declarations.function_scoped_declaration(declaration_query)) {
				found = true;
				return;
			}
			this._traversal.for_each_child(candidate, visit);
		};
		visit(query.body);
		return found;
	}

	/** Responsibilities: _callable body variable search_. **/
	private body_variables_shadowed(query: CallableBodyShadowQuery): boolean {
		if (!this._loops.is_block(query.body)) {
			return false;
		}
		return this.block_variables_shadowed({ body: query.body, variable_name: query.variable_name });
	}

	/** Responsibilities: _function variable search_. **/
	private function_variables_shadowed(query: FunctionVariableShadowQuery): boolean {
		const declaration = this._callables.executable_function_like(query.callable_node);
		return declaration.evaluate(
			() => false,
			(_, body) => this.body_variables_shadowed({ body, variable_name: query.variable_name }),
		);
	}

	/** Responsibilities: _scope shadow dependency initialization_. **/
	public constructor(scope: ts.Node, adapters: TypeScriptAstAdapterDependencies) {
		this._scope = scope;
		this._declarations = new IntegrationDeclarationShadows(adapters);
		this._traversal = adapters.compiler.traversal;
		this._callables = adapters.declarations.callables;
		this._loops = adapters.statements.loops;
	}

	/** Responsibilities: _scope declaration shadowing_. **/
	public scope_shadows(query: ScopeShadowQuery): boolean {
		let body_shadowed = false;
		if (this._callables.is_function_like(query.scope_node)) {
			body_shadowed = this.function_variables_shadowed({
				callable_node: query.scope_node,
				variable_name: query.imported_name,
			});
		}
		const declaration_shadowed = this._declarations.scope_binding_shadowed(query);
		return [body_shadowed, declaration_shadowed].some(Boolean);
	}

	/** Responsibilities: _identifier scope shadowing_. **/
	public shadowed(identifier_node: ts.Identifier): boolean {
		const scope_owner = this._scope.parent;
		let current: ts.Node | undefined = identifier_node.parent;
		while (current !== undefined) {
			const query: ScopeShadowQuery = { scope_node: current, imported_name: identifier_node.text };
			if (this.scope_shadows(query)) {
				return true;
			}
			if (current === scope_owner) {
				break;
			}
			current = current.parent;
		}
		return false;
	}
}
