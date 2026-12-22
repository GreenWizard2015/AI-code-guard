import type { JestAssertionAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _temporary object alias indexing_, _alias reference counts_. **/
export class JestInlineAssertionAliasAnalysis {
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _temporary alias reference names_. **/
	private reference_name(node: ts.Node, alias_declarations: ReadonlyMap<string, ts.VariableDeclaration>): string {
		if (!this._expressions.shape.is_identifier(node)) {
			return "";
		}
		if (!alias_declarations.has(node.text)) {
			return "";
		}
		if (this.is_declaration_name(node)) {
			return "";
		}
		return node.text;
	}

	/** Responsibilities: _non-reference identifier locations_. **/
	private is_declaration_name(node: ts.Identifier): boolean {
		const parent = node.parent;
		if (this._declarations.members.is_variable_declaration(parent) && parent.name === node) {
			return true;
		}
		if (this._expressions.shape.is_property_access(parent) && parent.name === node) {
			return true;
		}
		if (this._expressions.shape.is_property_assignment(parent) && parent.name === node) {
			return true;
		}
		if (this._declarations.callables.is_method_declaration(parent) && parent.name === node) {
			return true;
		}
		return this._declarations.members.is_property_declaration(parent) && parent.name === node;
	}

	/** Responsibilities: _object literal alias indexing_. **/
	private append_literal_alias(
		aliases: Map<string, ts.VariableDeclaration>,
		declaration: ts.VariableDeclaration,
	): void {
		if (!this._expressions.shape.is_identifier(declaration.name)) {
			return;
		}
		const initializer = declaration.initializer;
		if (initializer === undefined || !this._expressions.shape.is_object_literal(initializer)) {
			return;
		}
		aliases.set(declaration.name.text, declaration);
	}

	/** Responsibilities: _alias index dependencies_. **/
	public constructor(ast_adapters: JestAssertionAstAdapterDependencies) {
		this._expressions = ast_adapters.expressions;
		this._declarations = ast_adapters.declarations;
		this._traversal = ast_adapters.traversal;
	}

	/** Responsibilities: _temporary alias reference counts_. **/
	public reference_counts(
		reference_scope: ts.Block,
		alias_declarations: ReadonlyMap<string, ts.VariableDeclaration>,
	): Map<string, number> {
		const counts = new Map<string, number>();
		const visit = (node: ts.Node): void => {
			const name = this.reference_name(node, alias_declarations);
			if (name.length > 0) {
				counts.set(name, (counts.get(name) ?? 0) + 1);
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(reference_scope);
		return counts;
	}

	/** Responsibilities: _temporary object declarations_. **/
	public object_literal_aliases(suite_body: ts.Block): Map<string, ts.VariableDeclaration> {
		const aliases = new Map<string, ts.VariableDeclaration>();
		for (const statement of suite_body.statements) {
			if (!this._declarations.members.is_variable_statement(statement)) {
				continue;
			}
			for (const declaration of statement.declarationList.declarations) {
				this.append_literal_alias(aliases, declaration);
			}
		}
		return aliases;
	}
}
