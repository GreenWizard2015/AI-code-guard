import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { ClassMemberComposition } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/class_member_composition";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _class rule registration_, _class AST selection_. **/
export class TypeScriptClassMemberRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _declarations: TypeScriptVariableDeclarationIndexContract;
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _class registration dependencies_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		declarations: TypeScriptVariableDeclarationIndexContract,
		aliases: TypeScriptObjectAliasDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry = registry;
		this._declarations = declarations;
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _class member AST registration_. **/
	public register(): void {
		const rule_composition = new ClassMemberComposition(
			this._declarations,
			this._aliases,
			this._ast_adapters,
		);
		const class_rules = rule_composition.rules();
		this._registry.register(class_rules, this.syntax_kinds());
	}

	/** Responsibilities: _class member syntax kinds_. **/
	public syntax_kinds(): ts.SyntaxKind[] {
		return [
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.PropertyDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.PrefixUnaryExpression,
			ts.SyntaxKind.PostfixUnaryExpression,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.ForInStatement,
			ts.SyntaxKind.ForOfStatement,
		];
	}
}
