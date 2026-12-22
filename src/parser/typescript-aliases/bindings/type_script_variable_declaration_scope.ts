import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptVariableDeclarationScopeContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _full variable declaration inventory_, _member-boundary variable declaration inventory_. **/
export class TypeScriptVariableDeclarationScope implements TypeScriptVariableDeclarationScopeContract {
	private readonly _root: ts.Node;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _declarations_by_kind: Map<string, readonly ts.VariableDeclaration[]>;
	private readonly _function_scope_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _complete variable declaration collection_. **/
	private append_all(candidate: ts.Node, declarations: ts.VariableDeclaration[]): void {
		if (this._members.is_variable_declaration(candidate)) {
			declarations.push(candidate);
		}
		candidate.forEachChild((child) => this.append_all(child, declarations));
	}

	/** Responsibilities: _scope member variable collection_. **/
	private collect_members(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		const pending = [this._root];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			this.append_member_scope(node, pending, declarations);
		}
		declarations.reverse();
		return declarations;
	}

	/** Responsibilities: _member scope traversal_. **/
	private append_member_scope(member_scope: ts.Node, pending: ts.Node[], declarations: ts.VariableDeclaration[]): void {
		if (member_scope !== this._root && this._function_scope_kinds.has(member_scope.kind)) {
			return;
		}
		if (this._members.is_variable_declaration(member_scope)) {
			declarations.push(member_scope);
		}
		member_scope.forEachChild((child) => {
			pending.push(child);
		});
	}

	/** Responsibilities: _variable declaration scope initialization_. **/
	public constructor(root: ts.Node, members: TypeScriptAstMemberDeclarationAdapterProtocol) {
		this._root = root;
		this._members = members;
		this._declarations_by_kind = new Map<string, readonly ts.VariableDeclaration[]>();
		this._function_scope_kinds = new Set([
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.MethodSignature,
		]);
	}

	/** Responsibilities: _complete variable declaration lookup_. **/
	public all_variable_declarations(): readonly ts.VariableDeclaration[] {
		const cached = this._declarations_by_kind.get("all");
		if (cached !== undefined) {
			return cached;
		}
		const declarations: ts.VariableDeclaration[] = [];
		this.append_all(this._root, declarations);
		this._declarations_by_kind.set("all", declarations);
		return declarations;
	}

	/** Responsibilities: _member variable declaration lookup_. **/
	public member_variable_declarations(): readonly ts.VariableDeclaration[] {
		const cached = this._declarations_by_kind.get("members");
		if (cached !== undefined) {
			return cached;
		}
		const declarations = this.collect_members();
		this._declarations_by_kind.set("members", declarations);
		return declarations;
	}
}
