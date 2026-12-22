import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptLiteralConstantRules } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/type_script_literal_constant_rules";
import type { TypeScriptFileConstraintRuleRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptFilePrivateMemberRules } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_private_member_rules";
import { TypeScriptFileJestRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/type_script_file_jest_rules";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import ts from "typescript";

/** Responsibilities: _file constraint registration_, _member rule routing_. **/
export class TypeScriptFileConstraintRuleRegistrations implements TypeScriptFileConstraintRuleRegistrationsContract {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _expression_names: ExpressionNamesContract;

	/** Responsibilities: _constraint registration dependencies_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
		expression_names: ExpressionNamesContract,
	) {
		this._registry = registry;
		this._registry_constructor = registry_constructor;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
		this._expression_names = expression_names;
	}

	/** Responsibilities: _file constraint rule registration_. **/
	public register_constraints(): void {
		this._registry.register(
			new TypeScriptFilePrivateMemberRules(this._registry_constructor, this._ast_adapters, this._path_adapter),
			[
				ts.SyntaxKind.ClassDeclaration,
				ts.SyntaxKind.ClassExpression,
				ts.SyntaxKind.PropertyAccessExpression,
				ts.SyntaxKind.ElementAccessExpression,
			],
		);
		this._registry.register(
			new TypeScriptFileJestRules(this._ast_adapters, this._expression_names),
			[ts.SyntaxKind.SourceFile],
		);
		this._registry.register(new TypeScriptLiteralConstantRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.SourceFile,
		]);
	}
}
