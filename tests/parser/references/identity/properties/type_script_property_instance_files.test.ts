import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { INSTANCE_PROPERTY_SIDE } from "src/constants";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TypeScriptPropertyInstanceFiles } from "src/parser/references/identity/properties/type_script_property_instance_files";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("TypeScript property instance files", () => {
	test("resolves imported class files from declared property types", () => {
		const source = ts.createSourceFile(
			"consumer.ts",
			"class Consumer { service: Service; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const class_declaration = source.statements.find(ts.isClassDeclaration);
		assert.ok(class_declaration);
		const property = class_declaration.members.find(ts.isPropertyDeclaration);
		assert.ok(property);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const files = new TypeScriptPropertyInstanceFiles(
			new Map([["Service", "service.ts"]]),
			new DeclarationPredicates(
				new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
				new ConstructorExpressionRules(ast_adapters),
				ast_adapters,
			),
			ast_adapters,
		);
		files.collect(property, "consumer.ts", "Consumer");

		expect(files.file("consumer.ts", "Consumer", "service", INSTANCE_PROPERTY_SIDE)).toBe("service.ts");
	});

	test("resolves imported class files from property initializers", () => {
		const source = ts.createSourceFile(
			"consumer.ts",
			"class Consumer { service = new Service(); }",
			ts.ScriptTarget.Latest,
			true,
		);
		const class_declaration = source.statements.find(ts.isClassDeclaration);
		assert.ok(class_declaration);
		const property = class_declaration.members.find(ts.isPropertyDeclaration);
		assert.ok(property);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const files = new TypeScriptPropertyInstanceFiles(
			new Map([["Service", "service.ts"]]),
			new DeclarationPredicates(
				new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
				new ConstructorExpressionRules(ast_adapters),
				ast_adapters,
			),
			ast_adapters,
		);
		files.collect(property, "consumer.ts", "Consumer");

		expect(files.file("consumer.ts", "Consumer", "service", INSTANCE_PROPERTY_SIDE)).toBe("service.ts");
	});
});
