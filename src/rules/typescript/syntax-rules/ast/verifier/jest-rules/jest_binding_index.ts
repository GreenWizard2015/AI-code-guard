import type { JestNodeScopes, JestScopeBindingMaps, JestScopeParents } from "src/model_types";
import type { JestBindingIndexContract, JestDeclarationBindingRegistration } from "src/testing_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest lexical bindings_, _scope shadowing_. **/
export class JestBindingIndex implements JestBindingIndexContract {
	private readonly _bindings: JestScopeBindingMaps;
	private readonly _parent_scopes: JestScopeParents;
	private readonly _node_scopes: JestNodeScopes;
	private readonly _source_file: ts.SourceFile;
	private readonly _indexed_sources: WeakSet<ts.SourceFile>;
	private readonly _async_declarations: Set<ts.Declaration>;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _lexical scope boundary selection_. **/
	private scope_boundary(scope_candidate: ts.Node, inherited_scope: ts.Node): ts.Node {
		if (scope_candidate === this._source_file) {
			return inherited_scope;
		}
		if (this.is_scope_boundary(scope_candidate)) {
			return scope_candidate;
		}
		return inherited_scope;
	}

	/** Responsibilities: _lexical scope node classification_. **/
	private is_scope_boundary(scope_candidate: ts.Node): boolean {
		const is_block = this._loop_statements.is_block(scope_candidate);
		const is_function = this._callables.is_function_like(scope_candidate);
		return is_block || is_function;
	}

	/** Responsibilities: _callable declaration classification_. **/
	private is_callable_declaration(callable_candidate: ts.Node): boolean {
		const is_function = this._callables.is_function_declaration(callable_candidate);
		const is_class = this._callables.is_class_declaration(callable_candidate);
		return is_function || is_class;
	}

	/** Responsibilities: _scope binding registration_. **/
	private register(scope: ts.Node, name: string, declaration: ts.Declaration): void {
		let bindings = this._bindings.get(scope);
		if (bindings === undefined) {
			bindings = new Map<string, ts.Declaration>();
			this._bindings.set(scope, bindings);
		}
		if (!bindings.has(name)) {
			bindings.set(name, declaration);
		}
	}

	/** Responsibilities: _declaration name registration_. **/
	private register_declaration(registration: JestDeclarationBindingRegistration): void {
		const candidate = registration.candidate;
		if (this._members.is_variable_declaration(candidate)) {
			if (this._expression_shape.is_identifier(candidate.name)) {
				this.register(registration.scope, candidate.name.text, candidate);
			}
			return;
		}
		if (this._members.is_parameter(candidate)) {
			if (this._expression_shape.is_identifier(candidate.name)) {
				this.register(registration.scope, candidate.name.text, candidate);
			}
			return;
		}
		this.register_named_binding(registration);
	}

	/** Responsibilities: _named declaration binding registration_. **/
	private register_named_binding(registration: JestDeclarationBindingRegistration): void {
		const candidate = registration.candidate;
		if (this._callables.is_function_declaration(candidate)) {
			this.register_function_binding(registration.scope, candidate);
			return;
		}
		if (this._callables.is_class_declaration(candidate)) {
			const name = candidate.name;
			if (name !== undefined) {
				this.register(registration.scope, name.text, candidate);
			}
		}
	}

	/** Responsibilities: _function declaration binding registration_. **/
	private register_function_binding(scope: ts.Node, candidate: ts.FunctionDeclaration): void {
		const name = candidate.name;
		if (name === undefined) {
			return;
		}
		this.register(scope, name.text, candidate);
		if (this._semantics.async_callable(candidate)) {
			this._async_declarations.add(candidate);
		}
	}

	/** Responsibilities: _scope binding collection_. **/
	private collect(traversal_node: ts.Node, inherited_scope: ts.Node): void {
		const active_scope = this.scope_boundary(traversal_node, inherited_scope);
		const has_new_scope = active_scope !== inherited_scope;
		if (has_new_scope) {
			this._bindings.set(active_scope, new Map<string, ts.Declaration>());
			this._parent_scopes.set(active_scope, inherited_scope);
		}
		this._node_scopes.set(traversal_node, active_scope);
		if (this.is_callable_declaration(traversal_node)) {
			this.register_declaration({ scope: inherited_scope, candidate: traversal_node });
		}
		this.register_declaration({ scope: active_scope, candidate: traversal_node });
		this._traversal.for_each_child(traversal_node, (child) => this.collect(child, active_scope));
	}

	/** Responsibilities: _lazy binding index construction_. **/
	private ensure_indexed(): void {
		if (this._indexed_sources.has(this._source_file)) {
			return;
		}
		this._bindings.set(this._source_file, new Map<string, ts.Declaration>());
		this.collect(this._source_file, this._source_file);
		this._indexed_sources.add(this._source_file);
	}

	/** Responsibilities: _binding index initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._bindings = new WeakMap<ts.Node, Map<string, ts.Declaration>>();
		this._parent_scopes = new WeakMap<ts.Node, ts.Node>();
		this._node_scopes = new WeakMap<ts.Node, ts.Node>();
		this._source_file = source_file;
		this._indexed_sources = new WeakSet<ts.SourceFile>();
		this._async_declarations = new Set<ts.Declaration>();
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._loop_statements = ast_adapters.statements.loops;
		this._semantics = ast_adapters.compiler.compiler_semantics;
		this._traversal = ast_adapters.compiler.traversal;
	}

	/** Responsibilities: _async declaration invocation_. **/
	public async_call(call: ts.CallExpression): boolean {
		if (!this._expression_shape.is_identifier(call.expression)) {
			return false;
		}
		return this.binding_is(call.expression, this._async_declarations);
	}

	/** Responsibilities: _lexical declaration membership resolution_. **/
	public binding_is(identifier: ts.Identifier, declarations: ReadonlySet<ts.Declaration>): boolean {
		this.ensure_indexed();
		let scope = this._node_scopes.get(identifier);
		while (scope !== undefined) {
			const scope_bindings = this._bindings.get(scope);
			if (scope_bindings !== undefined) {
				if (scope_bindings.has(identifier.text)) {
					const declaration = scope_bindings.get(identifier.text);
					return declaration !== undefined && declarations.has(declaration);
				}
			}
			scope = this._parent_scopes.get(scope);
		}
		return false;
	}
}
