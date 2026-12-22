import { describe, expect, test } from "@jest/globals";
import { TypeScriptThisReceiver } from "src/parser/references/instance/type_script_this_receiver";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("TypeScript this receiver", () => {
	test("detects static modifiers on class members", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service { static run() {} }",
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const adapter = ast_adapters.compiler.modifiers;
		let found_static = false;
		const class_node = source.statements.find(ts.isClassDeclaration);
		if (class_node !== undefined) {
			const method = class_node.members.find(ts.isMethodDeclaration);
			if (method !== undefined) {
				found_static = adapter.static_modifier_present(method);
			}
		}

		expect(found_static).toBe(true);
	});

	test("resolves this from an instance field initializer", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service { callback = this; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const modifier_adapter = ast_adapters.compiler.modifiers;
		const receiver = new TypeScriptThisReceiver(
			source,
			new Map<string, string>(),
			ast_adapters,
			modifier_adapter,
		);
		let owner = "";
		const class_node = source.statements.find(ts.isClassDeclaration);
		if (class_node !== undefined) {
			const field = class_node.members.find(ts.isPropertyDeclaration);
			if (field !== undefined && field.initializer !== undefined) {
				owner = receiver.owner(field.initializer);
			}
		}

		expect(owner).toBe("Service");
	});

	test("resolves this from an instance method", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service { run() { return this; } }",
			ts.ScriptTarget.Latest,
			true,
		);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const modifier_adapter = ast_adapters.compiler.modifiers;
		const receiver = new TypeScriptThisReceiver(
			source,
			new Map<string, string>(),
			ast_adapters,
			modifier_adapter,
		);
		let owner = "";
		const class_node = source.statements.find(ts.isClassDeclaration);
		if (class_node !== undefined) {
			const method = class_node.members.find(ts.isMethodDeclaration);
			if (method !== undefined && method.body !== undefined) {
				const statement = method.body.statements.find(ts.isReturnStatement);
				if (statement !== undefined && statement.expression !== undefined) {
					owner = receiver.owner(statement.expression);
				}
			}
		}

		expect(owner).toBe("Service");
	});
});
