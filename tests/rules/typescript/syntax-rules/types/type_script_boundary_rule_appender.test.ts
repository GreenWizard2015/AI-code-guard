import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptVariableDeclarationIndex } from "src/linting/type_script_variable_declaration_index";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { GETATTR, SETATTR } from "src/parser/internals/constants";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { TypeScriptOverloadRules } from "src/rules/typescript/syntax-rules/callables/call-aliases/type_script_overload_rules";
import { TypeScriptExpressionDeclarationRules } from "src/rules/typescript/syntax-rules/expressions/type_script_expression_declaration_rules";
import { CompositeStateTypeRules } from "src/rules/typescript/syntax-rules/types/composite_state_type_rules";
import { NullableTypeRules } from "src/rules/typescript/syntax-rules/types/nullable_type_rules";
import { TypeScriptBoundaryRuleAppender } from "src/rules/typescript/syntax-rules/types/type_script_boundary_rule_appender";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("TypeScript boundary rule appender", () => {
	test("shares cached declarations while resolving getattr and setattr aliases", () => {
		const source_file = ts.createSourceFile(
			"boundary-aliases.ts",
			'const read_member = getattr; const write_member = setattr; read_member(target, "name"); write_member(target, "name", value);',
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters,
		});
		const nullable = new NullableTypeRules(new Set(), ast_adapters);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const appender = new TypeScriptBoundaryRuleAppender(
			{
				nullable_type_rules: nullable,
				composite_state_type: new CompositeStateTypeRules(nullable, ast_adapters),
				variable_declaration_index: new TypeScriptVariableDeclarationIndex(ast_adapters),
				declaration_index,
				expression_declaration_rules: new TypeScriptExpressionDeclarationRules(
					new TypeScriptOverloadRules(ast_adapters.typescript),
					ast_adapters.typescript,
				),
				expression_operator_rules: { append: () => undefined },
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				getattr_aliases: new TypeScriptExpressionAliases(
					"getattr",
					declaration_index,
					expression_names,
					ast_adapters.expressions,
				),
				setattr_aliases: new TypeScriptExpressionAliases(
					"setattr",
					declaration_index,
					expression_names,
					ast_adapters.expressions,
				),
				expression_names,
			},
			ast_adapters,
		);
		scenario.append_calls(appender);

		expect(scenario.rule_ids()).toEqual([GETATTR, SETATTR]);
	});

	test("reuses one declaration index for direct getattr and setattr calls", () => {
		const source_file = ts.createSourceFile(
			"direct-boundary-calls.ts",
			'getattr(target, "name"); setattr(target, "name", value);',
			ts.ScriptTarget.Latest,
			true,
		);
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		const nullable = new NullableTypeRules(new Set(), ast_adapters);
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies());
		const expression_names = new TypeScriptExpressionNames();
		const appender = new TypeScriptBoundaryRuleAppender(
			{
				nullable_type_rules: nullable,
				composite_state_type: new CompositeStateTypeRules(nullable, ast_adapters),
				variable_declaration_index: new TypeScriptVariableDeclarationIndex(ast_adapters),
				declaration_index,
				expression_declaration_rules: new TypeScriptExpressionDeclarationRules(
					new TypeScriptOverloadRules(ast_adapters.typescript),
					ast_adapters.typescript,
				),
				expression_operator_rules: { append: () => undefined },
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				getattr_aliases: new TypeScriptExpressionAliases(
					"getattr",
					declaration_index,
					expression_names,
					ast_adapters.expressions,
				),
				setattr_aliases: new TypeScriptExpressionAliases(
					"setattr",
					declaration_index,
					expression_names,
					ast_adapters.expressions,
				),
				expression_names,
			},
			ast_adapters,
		);
		scenario.append_calls(appender);

		expect(scenario.rule_ids()).toEqual([GETATTR, SETATTR]);
	});
});
