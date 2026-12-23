import type {
	ConstructorExpressionRulesAdapterProtocol,
	ConstructorRulesContract,
	DeclarationPredicatesContract,
} from "src/parser/analysis/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstModifierAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptClassDeclarationPredicatesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _declaration classification_, _constructor analysis_. **/
export class DeclarationPredicates
	implements DeclarationPredicatesContract, TypeScriptClassDeclarationPredicatesContract
{
	private readonly _static_kind: ts.SyntaxKind;
	private readonly _constructor_rules: ConstructorRulesContract;
	private readonly _expression_rules: ConstructorExpressionRulesAdapterProtocol;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _modifiers: TypeScriptAstModifierAdapterProtocol;
	private readonly _parameter_property_kinds: ReadonlySet<ts.SyntaxKind>;

	/** Responsibilities: _declaration predicate initialization_. **/
	public constructor(
		constructor_rules: ConstructorRulesContract,
		expression_rules: ConstructorExpressionRulesAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._static_kind = ts.SyntaxKind.StaticKeyword;
		this._constructor_rules = constructor_rules;
		this._expression_rules = expression_rules;
		this._declarations = ast_adapters.declarations;
		this._modifiers = ast_adapters.compiler.modifiers;
		this._parameter_property_kinds = new Set([
			ts.SyntaxKind.PublicKeyword,
			ts.SyntaxKind.ProtectedKeyword,
			ts.SyntaxKind.PrivateKeyword,
			ts.SyntaxKind.ReadonlyKeyword,
			ts.SyntaxKind.OverrideKeyword,
		]);
	}

	/** Responsibilities: _static declaration classification_. **/
	public static_declaration(declaration_node: ts.Node): boolean {
		const callables = this._declarations.callables;
		if (callables.is_method_declaration(declaration_node)) {
			return this._modifiers.modifiers(declaration_node).some((modifier) => modifier.kind === this._static_kind);
		}
		if (callables.is_get_accessor(declaration_node)) {
			return this._modifiers.modifiers(declaration_node).some((modifier) => modifier.kind === this._static_kind);
		}
		if (callables.is_set_accessor(declaration_node)) {
			return this._modifiers.modifiers(declaration_node).some((modifier) => modifier.kind === this._static_kind);
		}
		if (!this._declarations.members.is_property_declaration(declaration_node)) {
			return false;
		}
		const modifiers = this._modifiers.modifiers(declaration_node);
		return modifiers.some((modifier) => modifier.kind === this._static_kind);
	}

	/** Responsibilities: _constructor parameter property_. **/
	public parameter_property(parameter_node: ts.Node): boolean {
		if (!this._declarations.members.is_parameter(parameter_node)) {
			return false;
		}
		if (!this._declarations.callables.is_constructor_declaration(parameter_node.parent)) {
			return false;
		}
		const modifiers = this._modifiers.modifiers(parameter_node);
		return modifiers.some((modifier) => this._parameter_property_kinds.has(modifier.kind));
	}

	/** Responsibilities: _constructor complexity classification_. **/
	public complex_constructor(constructor_node: ts.Node): boolean {
		if (!this._declarations.callables.is_constructor_declaration(constructor_node) || !constructor_node.body) {
			return false;
		}
		return constructor_node.body.statements.some((statement) => !this._constructor_rules.statement_allowed(statement));
	}

	/** Responsibilities: _instance field complexity_. **/
	public complex_field(field_node: ts.Node): boolean {
		if (!this._declarations.members.is_property_declaration(field_node)) {
			return false;
		}
		if (this.static_declaration(field_node)) {
			return false;
		}
		return !this._expression_rules.field_initializer_allowed(field_node);
	}
}
