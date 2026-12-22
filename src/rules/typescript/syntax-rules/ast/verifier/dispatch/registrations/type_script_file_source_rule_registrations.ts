import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { TypeScriptVariableDeclarationIndex } from "src/linting/type_script_variable_declaration_index";
import type { TypeScriptFileSourceRuleRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptFileTopLevelRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/declarations/type_script_file_top_level_rules";
import { TypeScriptGlobalCollectionRegistry } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_global_collection_registry";
import { TypeScriptFileParseRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/type_script_file_parse_rules";
import { TypeScriptFileHiddenGlobalRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_hidden_global_rules";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _file source rule registration_, _hidden global analysis_. **/
export class TypeScriptFileSourceRuleRegistrations implements TypeScriptFileSourceRuleRegistrationsContract {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _source registration dependencies_. **/
	public constructor(registry: ASTVerifierRegistrationContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._registry = registry;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _file source rule registration_. **/
	public register_source_rules(): void {
		this._registry.register(new TypeScriptFileParseRules(this._ast_adapters), [
			ts.SyntaxKind.SourceFile,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.VariableStatement,
			ts.SyntaxKind.ImportDeclaration,
		]);
		this._registry.register(
			new TypeScriptFileHiddenGlobalRules(
				new TypeScriptGlobalCollectionRegistry(
					new TypeScriptVariableDeclarationIndex(this._ast_adapters),
					this._ast_adapters,
				),
				this._ast_adapters.typescript,
			),
			[
				ts.SyntaxKind.SourceFile,
				ts.SyntaxKind.VariableStatement,
				ts.SyntaxKind.BinaryExpression,
				ts.SyntaxKind.CallExpression,
			],
		);
		this._registry.register(new TypeScriptFileTopLevelRules(this._ast_adapters.typescript), [ts.SyntaxKind.SourceFile]);
	}
}
