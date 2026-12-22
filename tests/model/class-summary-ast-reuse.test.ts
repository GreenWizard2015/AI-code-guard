import { describe, expect, test } from "@jest/globals";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { TypeScriptClassFieldMetadata } from "src/model/type_script_class_field_metadata";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";
import ts from "typescript";

describe("TypeScript class summary AST verification", () => {
	test("does not report implementation classes for a contract module", () => {
		const text = "export interface ReaderContract { read(): string; }";
		const source_file = ts.createSourceFile("protocols.ts", text, ts.ScriptTarget.Latest, true);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_factory = ast_file_fixture.registry_factory();
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			registry_factory,
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		scenario.append_tree(registry.build(text));

		expect(scenario.rule_ids()).not.toContain("top-level-classes");
	});

	test("does not report classes for an empty source", () => {
		const source_file = ts.createSourceFile("empty.ts", "", ts.ScriptTarget.Latest, true);
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const registry_factory = ast_file_fixture.registry_factory();
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), ast_adapters),
			registry_factory,
			ast_adapters,
			new NodePathAdapter(),
		);
		registry.initialize();
		const scenario = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: ast_adapters,
		});
		scenario.append_tree(registry.build(source_file.text));

		expect(scenario.rule_ids()).not.toContain("top-level-classes");
	});

	test("normalizes class field type and modifiers together", () => {
		const source_file = ts.createSourceFile(
			"fields.ts",
			"class Fields { private readonly label: string = ''; protected static count: number = 0; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const field_metadata = new TypeScriptClassFieldMetadata(source_file, ast_adapters);
		const fields = source_file.statements
			.filter(ts.isClassDeclaration)
			.flatMap((class_node) => field_metadata.class_fields(class_node));

		expect({
			count: fields.length,
			fields: Object.fromEntries(
				fields.map((field) => [
					field.name,
					{
						type: field.type,
						visibility: field.visibility,
						readonly: field.readonly,
						class_variable: field.class_variable,
					},
				]),
			),
		}).toEqual({
			count: 2,
			fields: {
				label: { type: "string", visibility: "private", readonly: true, class_variable: false },
				count: { type: "number", visibility: "protected", readonly: false, class_variable: true },
			},
		});
	});
});
