import type { JestScopeBindingMaps } from "src/model_types";
import type { JestExceptionFlagAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstControlStatementAdapterProtocol,
	TypeScriptAstLoopStatementAdapterProtocol,
} from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _Jest lexical scope index_, _identifier declaration lookup_. **/
export class JestExceptionFlagScopeIndex {
	private readonly _declarations: JestScopeBindingMaps;
	private readonly _source_file: ts.SourceFile;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _declaration_named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _statement_loops: TypeScriptAstLoopStatementAdapterProtocol;
	private readonly _statement_control: TypeScriptAstControlStatementAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _indexed_sources: WeakSet<ts.SourceFile>;

	/** Responsibilities: _loop declaration scope_. **/
	private loop_declaration_scope(parent: ts.Node): boolean {
		if (this._statement_loops.is_for_statement(parent)) {
			return true;
		}
		if (this._statement_loops.is_for_in(parent)) {
			return true;
		}
		return this._statement_loops.is_for_of(parent);
	}

	/** Responsibilities: _catch binding indexing_. **/
	private index_catch_binding(catch_clause: ts.CatchClause): void {
		const declaration = catch_clause.variableDeclaration;
		if (declaration !== undefined) {
			this.declare(declaration.name, declaration);
		}
	}

	/** Responsibilities: _function scope identification_. **/
	private function_scope(callable_candidate: ts.Node): boolean {
		switch (callable_candidate.kind) {
			case ts.SyntaxKind.FunctionDeclaration:
			case ts.SyntaxKind.FunctionExpression:
			case ts.SyntaxKind.ArrowFunction:
			case ts.SyntaxKind.MethodDeclaration:
			case ts.SyntaxKind.Constructor:
			case ts.SyntaxKind.GetAccessor:
			case ts.SyntaxKind.SetAccessor:
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _lexical scope identification_. **/
	private scope_node(scope_candidate: ts.Node): boolean {
		if (this.function_scope(scope_candidate) || this._declaration_named.is_source_file(scope_candidate)) {
			return true;
		}
		switch (scope_candidate.kind) {
			case ts.SyntaxKind.Block:
			case ts.SyntaxKind.CaseBlock:
			case ts.SyntaxKind.CatchClause:
			case ts.SyntaxKind.ForStatement:
			case ts.SyntaxKind.ForInStatement:
			case ts.SyntaxKind.ForOfStatement:
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _nearest function scope_. **/
	private nearest_function_scope(lexical_start: ts.Node): ts.Node {
		let current: ts.Node | undefined = lexical_start;
		while (current !== undefined) {
			if (this.function_scope(current) || this._declaration_named.is_source_file(current)) {
				return current;
			}
			current = current.parent;
		}
		return lexical_start.getSourceFile();
	}

	/** Responsibilities: _nearest lexical scope_. **/
	private nearest_lexical_scope(lexical_start: ts.Node): ts.Node {
		let current: ts.Node | undefined = lexical_start;
		while (current !== undefined && !this.scope_node(current)) {
			current = current.parent;
		}
		if (current === undefined) {
			return lexical_start.getSourceFile();
		}
		return current;
	}

	/** Responsibilities: _declaration scope resolution_. **/
	private declaration_scope(declaration: ts.Declaration): ts.Node {
		if (this._declaration_members.is_parameter(declaration)) {
			return this.nearest_function_scope(declaration.parent);
		}
		if (!this._declaration_members.is_variable_declaration(declaration)) {
			return declaration.getSourceFile();
		}
		return this.variable_scope(declaration);
	}

	/** Responsibilities: _variable declaration scope_. **/
	private variable_scope(declaration: ts.VariableDeclaration): ts.Node {
		const list = declaration.parent;
		if (!this._declaration_members.is_declaration_list(list)) {
			return declaration.getSourceFile();
		}
		if ((list.flags & ts.NodeFlags.BlockScoped) === 0) {
			return this.nearest_function_scope(list.parent);
		}
		if (this.loop_declaration_scope(list.parent)) {
			return list.parent;
		}
		return this.nearest_lexical_scope(list.parent);
	}

	/** Responsibilities: _lexical declaration registration_. **/
	private declare(name: ts.BindingName, declaration: ts.Declaration): void {
		if (!this._expression_shape.is_identifier(name)) {
			return;
		}
		const scope = this.declaration_scope(declaration);
		let names = this._declarations.get(scope);
		if (names === undefined) {
			const created_names = new Map<string, ts.Declaration>();
			this._declarations.set(scope, created_names);
			names = created_names;
		}
		names.set(name.text, declaration);
	}

	/** Responsibilities: _scope declaration indexing_. **/
	private index(traversal_node: ts.Node): void {
		if (this._declaration_members.is_variable_declaration(traversal_node)) {
			this.declare(traversal_node.name, traversal_node);
		} else if (this._declaration_members.is_parameter(traversal_node)) {
			this.declare(traversal_node.name, traversal_node);
		}
		if (this._statement_control.is_catch_clause(traversal_node)) {
			this.index_catch_binding(traversal_node);
		}
		this._traversal.for_each_child(traversal_node, (child) => this.index(child));
	}

	/** Responsibilities: _exception flag scope initialization_. **/
	public constructor(source_file: ts.SourceFile, adapters: JestExceptionFlagAstAdapterDependencies) {
		this._declarations = new WeakMap();
		this._source_file = source_file;
		this._expression_shape = adapters.expressions.shape;
		this._declaration_members = adapters.declarations.members;
		this._declaration_named = adapters.declarations.named;
		this._statement_loops = adapters.statements.loops;
		this._statement_control = adapters.statements.control;
		this._traversal = adapters.traversal;
		this._indexed_sources = new WeakSet();
	}

	/** Responsibilities: _source declaration index construction_. **/
	public index_declarations(): void {
		if (this._indexed_sources.has(this._source_file)) {
			return;
		}
		this.index(this._source_file);
		this._indexed_sources.add(this._source_file);
	}

	/** Responsibilities: _identifier binding lookup_. **/
	public binding(identifier: ts.Identifier): ts.Node {
		this.index_declarations();
		let current: ts.Node | undefined = identifier.parent;
		while (current !== undefined) {
			const declarations = this._declarations.get(current);
			if (declarations === undefined) {
				current = current.parent;
				continue;
			}
			const declaration = declarations.get(identifier.text);
			if (declaration !== undefined) {
				return declaration;
			}
			current = current.parent;
		}
		return identifier;
	}
}
