import type { TypeScriptLexicalScopeContract } from "src/model/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstControlStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _declaration scope resolution_, _assignment scope resolution_. **/
export class TypeScriptLexicalScope implements TypeScriptLexicalScopeContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _function_scope_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _lexical_scope_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _declarations: Map<string, { node: ts.Node; scope: ts.Node }[]>;
	private readonly _indexed_sources: WeakSet<ts.SourceFile>;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _control_statements: TypeScriptAstControlStatementAdapterProtocol;

	/** Responsibilities: _nearest function scope_. **/
	private nearest_function_scope(function_scope_query: ts.Node): ts.Node {
		let current: ts.Node | undefined = function_scope_query;
		while (current !== undefined) {
			if (this._function_scope_kinds.has(current.kind)) {
				return current;
			}
			current = current.parent;
		}
		return this._source_file;
	}

	/** Responsibilities: _nearest lexical scope_. **/
	private nearest_lexical_scope(lexical_scope_query: ts.Node): ts.Node {
		let current: ts.Node | undefined = lexical_scope_query;
		while (current !== undefined) {
			const is_lexical_scope = this._lexical_scope_kinds.has(current.kind);
			const is_function_scope = this._function_scope_kinds.has(current.kind);
			if (is_lexical_scope || is_function_scope) {
				return current;
			}
			current = current.parent;
		}
		return this._source_file;
	}

	/** Responsibilities: _binding declaration storage_. **/
	private declaration_name(declaration: ts.Node): string {
		if (this._members.is_variable_declaration(declaration)) {
			const name = declaration.name;
			if (this._expression_shape.is_identifier(name)) {
				return name.text;
			}
		}
		if (this._members.is_parameter(declaration)) {
			const name = declaration.name;
			if (this._expression_shape.is_identifier(name)) {
				return name.text;
			}
		}
		return "";
	}

	/** Responsibilities: _binding declaration indexing_. **/
	private append_declaration(subtree: ts.Node): void {
		const name = this.declaration_name(subtree);
		if (name.length > 0) {
			let declarations = this._declarations.get(name);
			if (declarations === undefined) {
				declarations = [];
				this._declarations.set(name, declarations);
			}
			declarations.push({ node: subtree, scope: this.declaration_scope(subtree) });
		}
		subtree.forEachChild((child) => this.append_declaration(child));
	}

	/** Responsibilities: _lazy declaration indexing_. **/
	private ensure_declarations(): void {
		if (this._indexed_sources.has(this._source_file)) {
			return;
		}
		this.append_declaration(this._source_file);
		this._indexed_sources.add(this._source_file);
	}

	/** Responsibilities: _prior binding detection_. **/
	private has_prior_declaration(name: string, scope: ts.Node, reference: ts.Node): boolean {
		const declarations = this._declarations.get(name);
		if (declarations === undefined) {
			return false;
		}
		const reference_start = reference.getStart(reference.getSourceFile());
		return declarations.some((entry) => {
			if (entry.scope !== scope) {
				return false;
			}
			return entry.node.getStart(entry.node.getSourceFile()) <= reference_start;
		});
	}

	/** Responsibilities: _scope resolver initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._function_scope_kinds = new Set([
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.Constructor,
		]);
		this._lexical_scope_kinds = new Set([
			ts.SyntaxKind.Block,
			ts.SyntaxKind.CaseBlock,
			ts.SyntaxKind.CatchClause,
			ts.SyntaxKind.ForStatement,
			ts.SyntaxKind.ForInStatement,
			ts.SyntaxKind.ForOfStatement,
			ts.SyntaxKind.ModuleBlock,
			ts.SyntaxKind.SourceFile,
		]);
		this._source_file = source_file;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._control_statements = ast_adapters.statements.control;
		this._declarations = new Map<string, { node: ts.Node; scope: ts.Node }[]>();
		this._indexed_sources = new WeakSet<ts.SourceFile>();
	}

	/** Responsibilities: _declaration lexical scope_. **/
	public declaration_scope(declaration: ts.Node): ts.Node {
		if (this._members.is_parameter(declaration)) {
			return this.nearest_function_scope(declaration);
		}
		if (this._members.is_variable_declaration(declaration)) {
			if (this._control_statements.is_catch_clause(declaration.parent)) {
				return declaration.parent;
			}
			const declaration_list = declaration.parent;
			if (this._members.is_declaration_list(declaration_list)) {
				if ((declaration_list.flags & ts.NodeFlags.BlockScoped) !== 0) {
					return this.nearest_lexical_scope(declaration);
				}
			}
		}
		return this.nearest_function_scope(declaration);
	}

	/** Responsibilities: _assignment binding scope_. **/
	public assignment_scope(assignment: ts.Node): ts.Node {
		this.ensure_declarations();
		if (!this._expression_shape.is_binary_expression(assignment)) {
			return this.declaration_scope(assignment);
		}
		const left = assignment.left;
		if (!this._expression_shape.is_identifier(left)) {
			return this.declaration_scope(assignment);
		}
		for (const scope of this.scope_chain(assignment)) {
			if (this.has_prior_declaration(left.text, scope, assignment)) {
				return scope;
			}
		}
		return this.nearest_function_scope(assignment);
	}

	/** Responsibilities: _visible scope chain_. **/
	public scope_chain(origin: ts.Node): readonly ts.Node[] {
		const scopes: ts.Node[] = [];
		let current: ts.Node | undefined = origin;
		while (current !== undefined) {
			const is_lexical_scope = this._lexical_scope_kinds.has(current.kind);
			const is_function_scope = this._function_scope_kinds.has(current.kind);
			if (is_lexical_scope || is_function_scope) {
				scopes.push(current);
			}
			current = current.parent;
		}
		if (scopes.length === 0) {
			scopes.push(this._source_file);
		}
		return scopes;
	}
}
