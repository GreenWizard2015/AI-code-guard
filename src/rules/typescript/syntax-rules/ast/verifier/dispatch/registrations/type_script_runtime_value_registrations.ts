import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { ObjectIntrinsicModel } from "src/linting/object_intrinsic_model";
import { StructuredValueRules } from "src/linting/structured_value_rules";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptValueNodeVerifier } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_value_node_verifier";
import type { TypeScriptRuntimeFakeObjectAssemblyOptions } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptRuntimeFakeObjectAssembly } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_runtime_fake_object_assembly";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _runtime verifier composition_, _syntax node registration_. **/
export class TypeScriptRuntimeValueRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _static expression evaluation_. **/
	private static_expression_values(
		expression_names: ExpressionNamesContract,
		expression_aliases: TypeScriptExpressionAliasesContract,
	): StaticExpressionValuesContract {
		const operations = new TypeScriptStaticExpressionOperations(expression_names, this._ast_adapters.expressions);
		const scope_index = new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript);
		return new TypeScriptStaticExpressionValues(
			operations,
			scope_index,
			expression_names,
			expression_aliases,
			this._aliases,
		);
	}

	/** Responsibilities: _runtime registration dependencies_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		aliases: TypeScriptObjectAliasDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry = registry;
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _runtime value verifier_. **/
	public verifier(): ASTSourceRuleContract {
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			this._aliases,
			expression_names,
			this._ast_adapters.expressions,
		);
		const values = this.static_expression_values(expression_names, expression_aliases);
		const structured_rules = new StructuredValueRules(values, this._ast_adapters);
		const object_rules = new ObjectIntrinsicModel(values, this._aliases, expression_names, this._ast_adapters);
		const fake_object_options: TypeScriptRuntimeFakeObjectAssemblyOptions = {
			aliases: this._aliases,
			ast_adapters: this._ast_adapters,
			expression_names,
			expression_aliases,
			values,
		};
		const fake_object_assembly = new TypeScriptRuntimeFakeObjectAssembly(fake_object_options);
		const fake_object = fake_object_assembly.fake_object();
		return new TypeScriptValueNodeVerifier(structured_rules, object_rules, fake_object, this._ast_adapters.typescript);
	}

	/** Responsibilities: _runtime node registration_. **/
	public register(): void {
		this._registry.register(this.verifier(), [
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.Identifier,
			ts.SyntaxKind.ObjectLiteralExpression,
		]);
	}
}
