import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptFileScopeRuleRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptFileDeclarationRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/declarations/type_script_file_declaration_rules";
import { TypeScriptFileNestedDeclarationRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/declarations/type_script_file_nested_declaration_rules";
import { TypeScriptFileAstRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_file_ast_rules";
import { TypeScriptFileSemanticRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_file_semantic_rules";
import { TypeScriptFileTextRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_file_text_rules";
import type { TypeScriptFileAstRulesOptions } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { TypeScriptFileNamespaceRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_namespace_rules";
import { TypeScriptProjectRuleResultCache } from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/type_script_project_rule_result_cache";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _file scope registration_, _declaration routing_. **/
export class TypeScriptFileScopeRuleRegistrations implements TypeScriptFileScopeRuleRegistrationsContract {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _scope registration dependencies_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._registry = registry;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _file scope rule registration_. **/
	public register_scope_rules(): void {
		const source_map_cache = new SourceFileMapCache();
		this._registry.register(
			new TypeScriptFileAstRules({
				project_rule_cache: new TypeScriptProjectRuleResultCache(),
				source_map_cache,
				text_rules: new TypeScriptFileTextRules(this._ast_adapters, this._path_adapter),
				declaration_rules: new TypeScriptFileDeclarationRules(this._path_adapter),
				semantic_rules: new TypeScriptFileSemanticRules(this._ast_adapters, this._path_adapter),
				path_adapter: this._path_adapter,
				ast_adapters: this._ast_adapters,
			} satisfies TypeScriptFileAstRulesOptions),
			[ts.SyntaxKind.SourceFile],
		);
		this._registry.register(new TypeScriptFileNamespaceRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.ModuleDeclaration,
		]);
		this._registry.register(new TypeScriptFileNestedDeclarationRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.ClassDeclaration,
			ts.SyntaxKind.ClassExpression,
			ts.SyntaxKind.TypeAliasDeclaration,
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.EnumDeclaration,
		]);
	}
}
