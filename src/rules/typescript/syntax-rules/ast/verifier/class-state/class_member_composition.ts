import { ValueRules } from "src/linting/value_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TemporaryAccessPredicates } from "src/parser/analysis/temporary_access_predicates";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptFieldWriteTargetIndex } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/type_script_field_write_target_index";
import { TypeScriptClassNodeRules } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/type_script_class_node_rules";
import { ClassValueComposition } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/class_value_composition";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type {
	TypeScriptClassDeclarationPredicatesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";
import type { TemporaryResultAccessAdapterProtocol } from "src/parser/analysis/protocols";
import type { ValueRulesContract } from "src/analysis_protocols";
import type { FieldWriteTargetContract } from "src/runtime_protocols";

/** Responsibilities: _class value analysis_, _member rule composition_. **/
export class ClassMemberComposition {
	private readonly _declarations: TypeScriptVariableDeclarationIndexContract;
	private readonly _aliases: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _static_values: ClassValueComposition;

	/** Responsibilities: _class member dependencies_. **/
	public constructor(
		declarations: TypeScriptVariableDeclarationIndexContract,
		aliases: TypeScriptObjectAliasDeclarationIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._declarations = declarations;
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
		this._static_values = new ClassValueComposition(aliases, ast_adapters);
	}

	/** Responsibilities: _class declaration predicates_. **/
	public declaration_predicates(): TypeScriptClassDeclarationPredicatesContract {
		const expression_rules = new ConstructorExpressionRules(this._ast_adapters);
		const constructor_rules = new ConstructorRules(this._ast_adapters, expression_rules);
		return new DeclarationPredicates(constructor_rules, expression_rules, this._ast_adapters);
	}

	/** Responsibilities: _field mutation targets_. **/
	public field_write_targets(): FieldWriteTargetContract {
		return new TypeScriptFieldWriteTargetIndex(
			this._ast_adapters.expressions.shape,
			this._ast_adapters.expressions.wrappers,
			this._ast_adapters.statements.loops,
			this._ast_adapters.declarations.members,
		);
	}

	/** Responsibilities: _class member rule assembly_. **/
	public rules(): ASTSourceRuleContract {
		const expression_names = new TypeScriptExpressionNames();
		const static_expression_values = this._static_values.static_expression_values(expression_names);
		const prototype_predicates = this._static_values.prototype_predicates(expression_names, static_expression_values);
		const value_rules: ValueRulesContract = new ValueRules(
			this._declarations,
			this._aliases,
			expression_names,
			this._ast_adapters,
		);
		const temporary_access: TemporaryResultAccessAdapterProtocol = new TemporaryAccessPredicates(this._ast_adapters);
		return new TypeScriptClassNodeRules({
			value_rules,
			prototype_predicates,
			declaration_predicates: this.declaration_predicates(),
			temporary_access,
			field_write_targets: this.field_write_targets(),
			ast_adapters: this._ast_adapters,
		});
	}
}
