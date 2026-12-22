import { describe, expect, test } from "@jest/globals";
import { INSTANCE_PROPERTY_SIDE, STATIC_PROPERTY_SIDE } from "src/constants";
import type { CallOwnerResolverContract } from "src/model/protocols";
import { TypeScriptReferenceResolution } from "src/model/typescript/type_script_reference_resolution";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TypeScriptInstanceBindings } from "src/parser/references/identity/instances/type_script_instance_bindings";
import { TypeScriptInstanceIndex } from "src/parser/references/identity/instances/type_script_instance_index";
import { TypeScriptPropertyState } from "src/parser/references/identity/properties/type_script_property_state";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import ts from "typescript";

describe("TypeScript property state", () => {
	test("keeps static and instance property slots separate during collection", () => {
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
			static_owner: state.property_owner({ owner: "Service", property: "dependency", side: STATIC_PROPERTY_SIDE }),
			instance_owner: state.property_owner({ owner: "Service", property: "dependency", side: INSTANCE_PROPERTY_SIDE }),
		}).toEqual({ static_owner: "StaticDependency", instance_owner: "InstanceDependency" });
	});

	test("stores explicit owners independently for static and instance properties", () => {
		const source = ts.createSourceFile("service.ts", "class Service {}", ts.ScriptTarget.Latest, true);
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
		state.store_object_property(
			{ owner: "Service", property: "dependency", side: STATIC_PROPERTY_SIDE },
			"StaticOwner",
		);
		state.store_object_property(
			{ owner: "Service", property: "dependency", side: INSTANCE_PROPERTY_SIDE },
			"InstanceOwner",
		);

		expect({
			static_owner: state.property_owner({ owner: "Service", property: "dependency", side: STATIC_PROPERTY_SIDE }),
			instance_owner: state.property_owner({ owner: "Service", property: "dependency", side: INSTANCE_PROPERTY_SIDE }),
		}).toEqual({ static_owner: "StaticOwner", instance_owner: "InstanceOwner" });
	});
});
