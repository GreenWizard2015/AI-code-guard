import assert from "node:assert/strict";
import { describe, expect, test } from "@jest/globals";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import type { CallOwnerResolverContract } from "src/model/protocols";
import { TypeScriptReferenceResolution } from "src/model/typescript/type_script_reference_resolution";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TypeScriptInstanceBindings } from "src/parser/references/identity/instances/type_script_instance_bindings";
import { TypeScriptInstanceIndex } from "src/parser/references/identity/instances/type_script_instance_index";
import { TypeScriptPropertyState } from "src/parser/references/identity/properties/type_script_property_state";
import { TypeScriptThisReceiver } from "src/parser/references/instance/type_script_this_receiver";
import ts from "typescript";

describe("reference identity ownership regressions", () => {
	test("resolves the latest instance binding before each reference", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"let service = new First(); const before = service; service = new Second(); const after = service; service = unknown; const unresolved = service;",
			ts.ScriptTarget.Latest,
			true,
		);
		const declarations = source.statements
			.filter(ts.isVariableStatement)
			.flatMap((statement) => statement.declarationList.declarations);
		const assignments = source.statements
			.filter(ts.isExpressionStatement)
			.map((statement) => statement.expression)
			.filter(ts.isBinaryExpression);
		const [instance_declaration, before, after, unresolved] = declarations;
		const [reassignment, unresolved_assignment] = assignments;
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const index = new TypeScriptInstanceIndex(source, new TypeScriptInstanceBindings(), ast_adapters);
		index.add("service", "FirstOwner", instance_declaration ?? source);
		index.add("service", "SecondOwner", reassignment ?? source);
		index.add("service", "", unresolved_assignment ?? source);

		expect({
			before: index.instance_owner("service", before ?? source),
			after: index.instance_owner("service", after ?? source),
			unresolved: index.instance_owner("service", unresolved ?? source),
		}).toEqual({
			before: { bound: true, value: "FirstOwner" },
			after: { bound: true, value: "SecondOwner" },
			unresolved: { bound: true, value: "" },
		});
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
		const receiver = new TypeScriptThisReceiver(
			source,
			new Map<string, string>(),
			ast_adapters,
			ast_adapters.compiler.modifiers,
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
		const receiver = new TypeScriptThisReceiver(
			source,
			new Map<string, string>(),
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);
		let owner = "";
		const class_node = source.statements.find(ts.isClassDeclaration);
		if (class_node !== undefined) {
			const method = class_node.members.find(ts.isMethodDeclaration);
			assert.ok(method && method.body);
			const statement = method.body.statements.find(ts.isReturnStatement);
			assert.ok(statement && statement.expression);
			owner = receiver.owner(statement.expression);
		}
		expect(owner).toBe("Service");
	});

	test("keeps static and instance property slots separate", () => {
		const source = ts.createSourceFile(
			"service.ts",
			"class Service { static dependency: StaticDependency; dependency: InstanceDependency; }",
			ts.ScriptTarget.Latest,
			true,
		);
		const call_owner: CallOwnerResolverContract = {
			resolve_reference: () => new TypeScriptReferenceResolution(""),
		};
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const state = new TypeScriptPropertyState(
			new Map<string, string>(),
			call_owner,
			new TypeScriptInstanceIndex(source, new TypeScriptInstanceBindings(), ast_adapters),
			new DeclarationPredicates(
				new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
				new ConstructorExpressionRules(ast_adapters),
				ast_adapters,
			),
			ast_adapters,
		);
		state.append_tree(source);
		expect({
			static_owner: state.property_owner({ owner: "Service", property: "dependency", side: "static" }),
			instance_owner: state.property_owner({ owner: "Service", property: "dependency", side: "instance" }),
		}).toEqual({ static_owner: "StaticDependency", instance_owner: "InstanceDependency" });
	});

});
