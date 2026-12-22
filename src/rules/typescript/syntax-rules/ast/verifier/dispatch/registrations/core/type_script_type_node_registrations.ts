import type { ASTVerifierRegistrationContract } from "src/ast_verifier_protocols";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TypeScriptTypeAliases } from "src/parser/typescript-aliases/type_script_type_aliases";
import { TypeScriptExpressionTypeRegistrations } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/core/type_script_expression_type_registrations";
import { AdapterDependencyFieldCountPolicy } from "src/rules/typescript/syntax-rules/types/adapter_dependency_field_count_policy";
import { ASTTypeRules } from "src/rules/typescript/syntax-rules/types/ast_type_rules";
import { DictionaryReturns } from "src/rules/typescript/syntax-rules/types/dictionary_returns";
import { DictionaryTypeIndex } from "src/rules/typescript/syntax-rules/types/dictionary_type_index";
import { InlineTypes } from "src/rules/typescript/syntax-rules/types/inline_types";
import { RestUnionImportedAliases } from "src/rules/typescript/syntax-rules/types/rest_union/rest_union_imported_aliases";
import { TypeOperations } from "src/rules/typescript/syntax-rules/types/shapes/type_operations";
import type {
	TypeScriptTypeRuleAliasOptions,
	TypeScriptTypeRuleIndexOptions,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _type rule composition_, _AST registration_. **/
export class TypeScriptTypeNodeRegistrations {
	private readonly _registry: ASTVerifierRegistrationContract;
	private readonly _declarations: TypeScriptVariableDeclarationIndexContract;
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _inline type registration_. **/
	private register_inline_types(): void {
		this._registry.register(
			new InlineTypes(
				new AdapterDependencyFieldCountPolicy(this._ast_adapters.typescript),
				this._ast_adapters.typescript,
			),
			[
				ts.SyntaxKind.InterfaceDeclaration,
				ts.SyntaxKind.TypeAliasDeclaration,
				ts.SyntaxKind.TypeLiteral,
				ts.SyntaxKind.FunctionType,
				ts.SyntaxKind.ClassExpression,
				ts.SyntaxKind.UnionType,
			],
		);
	}

	/** Responsibilities: _expression type-rule registration_. **/
	private register_type_rules(): void {
		const expression_rules = new ConstructorExpressionRules(this._ast_adapters);
		const indexes: TypeScriptTypeRuleIndexOptions = {
			variable_declaration_index: this._declarations,
			declaration_index: this._aliases,
			declaration_predicates: new DeclarationPredicates(
				new ConstructorRules(this._ast_adapters, expression_rules),
				expression_rules,
				this._ast_adapters,
			),
		};
		const aliases: TypeScriptTypeRuleAliasOptions = {
			type_aliases: new TypeScriptTypeAliases(this._ast_adapters),
			rest_union_aliases: new RestUnionImportedAliases(this._ast_adapters.typescript),
		};
		const expression_registration = new TypeScriptExpressionTypeRegistrations(
			this._registry,
			indexes,
			aliases,
			this._ast_adapters,
		);
		expression_registration.register();
	}

	/** Responsibilities: _type registration dependencies_. **/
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

	/** Responsibilities: _dictionary return registration_. **/
	public register_dictionary_returns(): void {
		this._registry.register(
			new DictionaryReturns(new DictionaryTypeIndex(this._ast_adapters.typescript), this._ast_adapters.typescript),
			[
				ts.SyntaxKind.Constructor,
				ts.SyntaxKind.MethodDeclaration,
				ts.SyntaxKind.GetAccessor,
				ts.SyntaxKind.SetAccessor,
				ts.SyntaxKind.FunctionDeclaration,
				ts.SyntaxKind.ArrowFunction,
				ts.SyntaxKind.FunctionExpression,
				ts.SyntaxKind.MethodSignature,
				ts.SyntaxKind.CallSignature,
				ts.SyntaxKind.ConstructSignature,
				ts.SyntaxKind.FunctionType,
				ts.SyntaxKind.ConstructorType,
			],
		);
	}

	/** Responsibilities: _type node rule registration_. **/
	public register_type_nodes(): void {
		this.register_type_rules();
		this.register_inline_types();
		this._registry.register(new TypeOperations(this._ast_adapters), [
			ts.SyntaxKind.TypeReference,
			ts.SyntaxKind.TypeOperator,
			ts.SyntaxKind.IndexedAccessType,
			ts.SyntaxKind.IntersectionType,
			ts.SyntaxKind.ConditionalType,
			ts.SyntaxKind.MappedType,
		]);
		this._registry.register(new ASTTypeRules(this._ast_adapters.typescript), [
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.TypeReference,
		]);
	}
}
