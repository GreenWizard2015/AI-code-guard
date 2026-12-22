import type { ASTSourceRuleContract, ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionOperators } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/core/type_script_expression_operators";
import type { TypeScriptExpressionTypeRegistrationsContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptOverloadRules } from "src/rules/typescript/syntax-rules/callables/call-aliases/type_script_overload_rules";
import { TypeScriptBooleanIdentityAnalysis } from "src/rules/typescript/syntax-rules/expressions/boolean/type_script_boolean_identity_analysis";
import { TypeScriptOperatorPrecedence } from "src/rules/typescript/syntax-rules/expressions/type_script_operator_precedence";
import { TypeScriptExpressionContainers } from "src/rules/typescript/syntax-rules/expressions/type_script_expression_containers";
import { TypeScriptExpressionDeclarationRules } from "src/rules/typescript/syntax-rules/expressions/type_script_expression_declaration_rules";
import { TypeScriptExpressionOperatorContainment } from "src/rules/typescript/syntax-rules/expressions/type_script_expression_operator_containment";
import { TypeScriptTypeRules } from "src/rules/typescript/syntax-rules/types/type_script_type_rules";
import type {
	TypeScriptTypeRuleAliasOptions,
	TypeScriptTypeRuleExpressionOptions,
	TypeScriptTypeRuleIndexOptions,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptExpressionContainersContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _declaration rules_, _expression type rules_. **/
export class TypeScriptExpressionTypeRegistrations implements TypeScriptExpressionTypeRegistrationsContract {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _indexes: TypeScriptTypeRuleIndexOptions;
	private readonly _aliases: TypeScriptTypeRuleAliasOptions;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _operators: TypeScriptExpressionOperators;

	/** Responsibilities: _declaration type-rule registration_. **/
	private register_declaration_types(type_rules: ASTSourceRuleContract): void {
		this._registry.register(type_rules, [
			ts.SyntaxKind.InterfaceDeclaration,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.PropertySignature,
			ts.SyntaxKind.UnionType,
			ts.SyntaxKind.IntersectionType,
			ts.SyntaxKind.AnyKeyword,
			ts.SyntaxKind.UnknownKeyword,
			ts.SyntaxKind.ObjectKeyword,
			ts.SyntaxKind.TypeReference,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.MappedType,
			ts.SyntaxKind.TypeAliasDeclaration,
		]);
	}

	/** Responsibilities: _expression type-rule registration_. **/
	private register_expression_types(type_rules: ASTSourceRuleContract): void {
		this._registry.register(type_rules, [
			ts.SyntaxKind.PropertyDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.BinaryExpression,
			ts.SyntaxKind.CallExpression,
			ts.SyntaxKind.PropertyAccessExpression,
			ts.SyntaxKind.ElementAccessExpression,
			ts.SyntaxKind.TupleType,
			ts.SyntaxKind.ConditionalExpression,
			ts.SyntaxKind.Parameter,
			ts.SyntaxKind.ThrowStatement,
			ts.SyntaxKind.WhileStatement,
			ts.SyntaxKind.DoStatement,
			ts.SyntaxKind.ForStatement,
			ts.SyntaxKind.CatchClause,
			ts.SyntaxKind.TypeOfExpression,
			ts.SyntaxKind.TypeAssertionExpression,
			ts.SyntaxKind.NonNullExpression,
			ts.SyntaxKind.AsExpression,
			ts.SyntaxKind.SourceFile,
			ts.SyntaxKind.IfStatement,
		]);
	}

	/** Responsibilities: _expression type-rule options_. **/
	/** Responsibilities: _expression type-rule options_. **/
	private expression_options(): TypeScriptTypeRuleExpressionOptions {
		const operator_context = this._operators.context();
		const { expression_names } = operator_context;
		return {
			expression_declaration_rules: new TypeScriptExpressionDeclarationRules(
				new TypeScriptOverloadRules(this._ast_adapters.typescript),
				this._ast_adapters.typescript,
			),
			expression_operator_rules: this._operators.rules(operator_context),
			getattr_aliases: new TypeScriptExpressionAliases(
				"getattr",
				this._indexes.declaration_index,
				expression_names,
				this._ast_adapters.expressions,
			),
			setattr_aliases: new TypeScriptExpressionAliases(
				"setattr",
				this._indexes.declaration_index,
				expression_names,
				this._ast_adapters.expressions,
			),
			expression_names,
			operator_precedence: new TypeScriptOperatorPrecedence(this._ast_adapters.typescript),
			boolean_identity_analysis: new TypeScriptBooleanIdentityAnalysis(this._ast_adapters.typescript),
			expression_containers: this.expression_containers(),
		};
	}

	/** Responsibilities: _expression container assembly_. **/
	private expression_containers(): TypeScriptExpressionContainersContract {
		return new TypeScriptExpressionContainers(
			new TypeScriptExpressionOperatorContainment(this._ast_adapters.typescript),
			this._ast_adapters.typescript,
		);
	}

	/** Responsibilities: _type-rule dependency initialization_. **/
	public constructor(
		registry: ASTVerifierRegistrationContract,
		indexes: TypeScriptTypeRuleIndexOptions,
		aliases: TypeScriptTypeRuleAliasOptions,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._registry = registry;
		this._indexes = indexes;
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
		this._operators = new TypeScriptExpressionOperators(indexes, ast_adapters);
	}

	/** Responsibilities: _type rule registration_. **/
	public register(): void {
		const type_rules = new TypeScriptTypeRules({
			indexes: this._indexes,
			aliases: this._aliases,
			expressions: this.expression_options(),
			ast_adapters: this._ast_adapters,
		});
		this.register_declaration_types(type_rules);
		this.register_expression_types(type_rules);
	}
}
	
