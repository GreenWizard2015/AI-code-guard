import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { ConstructorScopeDeclarationIndexContract } from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstTraversalAdapterProtocol,
	TypeScriptCompilerSemanticsAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _constructor lexical declaration collection_, _scope declaration caching_. **/
export class ConstructorScopeDeclarationIndex implements ConstructorScopeDeclarationIndexContract {
	private readonly _declarations_by_scope: WeakMap<ts.Node, readonly ts.Node[]>;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _function scoped variable collection_. **/
	private append_function_variables(function_node: ts.Node, root: ts.Node, nodes: ts.Node[]): void {
		const nested_callable =
			function_node !== root &&
			(this._callables.is_function_like(function_node) || this._callables.is_class_like(function_node));
		if (nested_callable) {
			return;
		}
		if (!this._members.is_declaration_list(function_node)) {
			this._traversal.for_each_child(function_node, (child) => this.append_function_variables(child, root, nodes));
			return;
		}
		if (this._compiler_semantics.function_scoped(function_node)) {
			nodes.push(...function_node.declarations);
		}
		this._traversal.for_each_child(function_node, (child) => this.append_function_variables(child, root, nodes));
	}

	/** Responsibilities: _import declaration bindings_. **/
	private import_declarations(statement: ts.ImportDeclaration): ts.Node[] {
		const import_clause = statement.importClause;
		if (import_clause === undefined) {
			return [];
		}
		if (import_clause.namedBindings === undefined) {
			return [import_clause];
		}
		const bindings = import_clause.namedBindings;
		if (this._module_bindings.is_namespace_import(bindings)) {
			return [import_clause, bindings];
		}
		return [import_clause, ...bindings.elements];
	}

	/** Responsibilities: _statement declaration collection_. **/
	private statement_declarations(statements: readonly ts.Statement[]): ts.Node[] {
		const nodes: ts.Node[] = [];
		for (const statement of statements) {
			if (this._members.is_variable_statement(statement)) {
				nodes.push(...statement.declarationList.declarations);
				continue;
			}
			if (this._module_bindings.is_import_declaration(statement)) {
				nodes.push(...this.import_declarations(statement));
				continue;
			}
			nodes.push(statement);
		}
		return nodes;
	}

	/** Responsibilities: _switch clause declaration collection_. **/
	private case_declarations(case_block: ts.CaseBlock): ts.Node[] {
		const nodes: ts.Node[] = [];
		for (const clause of case_block.clauses) {
			nodes.push(...this.statement_declarations(clause.statements));
		}
		return nodes;
	}

	/** Responsibilities: _loop declaration collection_. **/
	private variable_initializer_declarations(loop_node: ts.Node): readonly ts.Node[] {
		if (this._loops.is_for_statement(loop_node)) {
			const initializer = loop_node.initializer;
			if (initializer === undefined) {
				return [];
			}
			return this.variable_list_declarations(initializer);
		}
		if (this._loops.is_for_in(loop_node) || this._loops.is_for_of(loop_node)) {
			return this.variable_list_declarations(loop_node.initializer);
		}
		return [];
	}

	/** Responsibilities: _loop binding declarations_. **/
	private variable_list_declarations(initializer: ts.Node): readonly ts.Node[] {
		if (this._members.is_declaration_list(initializer)) {
			return initializer.declarations;
		}
		return [];
	}

	/** Responsibilities: _constructor lexical declarations_. **/
	private constructor_declarations(constructor_node: ts.Node): ts.Node[] {
		if (!this._callables.is_constructor_declaration(constructor_node)) {
			return [];
		}
		const declarations: ts.Node[] = [...constructor_node.parameters];
		if (constructor_node.body !== undefined) {
			this.append_function_variables(constructor_node.body, constructor_node.body, declarations);
		}
		return declarations;
	}

	/** Responsibilities: _named scope bindings_. **/
	private named_scope_declarations(scope_node: ts.Node): ts.Node[] {
		if (this._callables.is_class_expression(scope_node)) {
			if (scope_node.name === undefined) {
				return [];
			}
			return [scope_node];
		}
		if (this._control.is_catch_clause(scope_node)) {
			const declaration = scope_node.variableDeclaration;
			if (declaration === undefined) {
				return [];
			}
			return [declaration];
		}
		return [];
	}

	/** Responsibilities: _special lexical declarations_. **/
	private special_scope_declarations(special_node: ts.Node): ts.Node[] {
		const declarations = this.constructor_declarations(special_node);
		declarations.push(...this.named_scope_declarations(special_node));
		declarations.push(...this.variable_initializer_declarations(special_node));
		return declarations;
	}

	/** Responsibilities: _scope declaration collection_. **/
	private collect_scope_declarations(scope_node: ts.Node): ts.Node[] {
		if (this._named_declarations.is_source_file(scope_node)) {
			return this.statement_declarations(scope_node.statements);
		}
		if (this._loops.is_block(scope_node)) {
			return this.statement_declarations(scope_node.statements);
		}
		if (this._named_declarations.is_module_block(scope_node)) {
			return this.statement_declarations(scope_node.statements);
		}
		if (this._loops.is_case_block(scope_node)) {
			return this.case_declarations(scope_node);
		}
		return this.special_scope_declarations(scope_node);
	}

	/** Responsibilities: _scope declaration index initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._compiler_semantics = ast_adapters.compiler.compiler_semantics;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named_declarations = ast_adapters.declarations.named;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._loops = ast_adapters.statements.loops;
		this._control = ast_adapters.statements.control;
		this._traversal = ast_adapters.compiler.traversal;
		this._declarations_by_scope = new WeakMap();
	}

	/** Responsibilities: _cached scope declarations_. **/
	public scope_declarations(scope: ts.Node): readonly ts.Node[] {
		const cached = this._declarations_by_scope.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const declarations = this.collect_scope_declarations(scope);
		this._declarations_by_scope.set(scope, declarations);
		return declarations;
	}
}
