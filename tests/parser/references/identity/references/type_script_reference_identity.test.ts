import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { NodePathAdapter } from "src/node_path_adapter";
import { ConstructorExpressionRules } from "src/parser/analysis/constructor_expression_rules";
import { ConstructorRules } from "src/parser/analysis/constructor_rules";
import { DeclarationPredicates } from "src/parser/analysis/declaration_predicates";
import { TypeScriptReferenceIdentity } from "src/parser/references/identity/references/type_script_reference_identity";
import { TypeScriptInstanceBindingNames } from "src/parser/references/instance/instance-resolution/type_script_instance_binding_names";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { TypeScriptReferenceIdentityFixture } from "tests/type_script_reference/type_script_reference_identity_fixture";

describe("TypeScript reference identity", () => {
	test("resolves an imported holder property to its service file", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/property-holder-identity";
		const texts = {
			"first.ts": "export class Service { public execute(): number { return 1; } }",
			"first-holder.ts": [
				"import { Service } from './first';",
				"export class Holder { public service = new Service(); }",
			].join("\n"),
			"consumer.ts": [
				"import { Holder as FirstHolder } from './first-holder';",
				"function first_use(): number { const holder = new FirstHolder(); return holder.service.execute(); }",
			].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const consumer = fixture.required_source_file(source_files, `${root}/consumer.ts`);
		const access = fixture.property_access(consumer, "execute");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const identity = new TypeScriptReferenceIdentity(
			{
				source_file: consumer,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(identity.method_reference(access, "Holder")).toEqual({ name: "execute", target_file: "first.ts" });
	});

	test("keeps repeated var bindings tied to the declaration before the call", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/repeated-var-identity";
		const texts = {
			"first.ts": "export class Service { public execute(): number { return 1; } }",
			"second.ts": "export class Service { public execute(): number { return 2; } }",
			"consumer.ts": [
				"import { Service as First } from './first'; import { Service as Second } from './second';",
				"function use(): number { var client = new First(); client.execute(); var client = new Second(); return client.execute(); }",
			].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const consumer = fixture.required_source_file(source_files, `${root}/consumer.ts`);
		const accesses = fixture.property_accesses(consumer, "execute");
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const identity = new TypeScriptReferenceIdentity(
			{
				source_file: consumer,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);
		const resolutions = accesses.map((candidate) => identity.method_reference(candidate, "Service"));
		const resolution = resolutions.at(0);

		expect({ access_count: accesses.length, resolution }).toEqual({
			access_count: 2,
			resolution: { name: "execute", target_file: "first.ts" },
		});
	});

	test("keeps factory results tied to their imported declaration file", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/factory-identity";
		const texts = {
			"first.ts": [
				"export class Service { public execute(): number { return 1; } }",
				"export function create(): Service { return new Service(); }",
			].join("\n"),
			"second.ts": "export class Service { public execute(): number { return 2; } }",
			"consumer.ts": ["import { create } from './first';", "const client = create();", "client.execute();"].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const consumer = fixture.required_source_file(source_files, `${root}/consumer.ts`);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const identity_resolver = new TypeScriptReferenceIdentity(
			{
				source_file: consumer,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);
		const identity = identity_resolver.method_reference(fixture.property_access(consumer, "execute"), "Service");

		expect(identity).toEqual({ name: "execute", target_file: "first.ts" });
	});

	test("resolves an inherited method to the declaring base class file", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/inherited-method-identity";
		const texts = {
			"base.ts": "export class Base { execute(): number { return 1; } }",
			"child.ts": "import { Base } from './base'; export class Child extends Base {}",
			"consumer.ts": "import { Child } from './child'; const child = new Child(); child.execute();",
		};
		const source_files = fixture.source_files(root, texts);
		const consumer = fixture.required_source_file(source_files, `${root}/consumer.ts`);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const resolver = new TypeScriptReferenceIdentity(
			{
				source_file: consumer,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(resolver.method_reference(fixture.property_access(consumer, "execute"), "Child")).toEqual({
			name: "execute",
			target_file: "base.ts",
		});
	});

	test("resolves a locally constructed class from the source index", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/local-class-identity";
		const texts = {
			"local.ts": [
				"class LocalService { execute(): number { return 1; } }",
				"const service = new LocalService();",
				"service.execute();",
			].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const local_file = fixture.required_source_file(source_files, `${root}/local.ts`);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const resolver = new TypeScriptReferenceIdentity(
			{
				source_file: local_file,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(resolver.method_reference(fixture.property_access(local_file, "execute"), "LocalService")).toEqual({
			name: "execute",
			target_file: "local.ts",
		});
	});

	test("resolves a nested local class while indexing its instance ownership", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/nested-local-class-identity";
		const texts = {
			"local.ts": [
				"function create_service(): void {",
				"\tclass LocalService { execute(): number { return 1; } }",
				"\tconst service = new LocalService();",
				"\tservice.execute();",
				"}",
			].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const local_file = fixture.required_source_file(source_files, `${root}/local.ts`);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const resolver = new TypeScriptReferenceIdentity(
			{
				source_file: local_file,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);

		expect(resolver.method_reference(fixture.property_access(local_file, "execute"), "LocalService")).toEqual({
			name: "execute",
			target_file: "local.ts",
		});
	});

	test("keeps same-named imported parameter types tied to their declaration file", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const fixture = new TypeScriptReferenceIdentityFixture();
		const root = "/virtual/parameter-identity";
		const texts = {
			"first.ts": "export class Service { public execute(): number { return 1; } }",
			"second.ts": "export class Service { public execute(): number { return 2; } }",
			"consumer.ts": [
				"import { Service as First } from './first'; import { Service as Second } from './second';",
				"export function use(client: First): number { return client.execute(); }",
				"export function read(): number { const local: Second = create_second(); return local.execute(); }",
			].join("\n"),
		};
		const source_files = fixture.source_files(root, texts);
		const consumer = fixture.required_source_file(source_files, `${root}/consumer.ts`);
		const adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = adapter_factory.dependencies();
		const accesses = fixture.property_accesses_by_owner(consumer, "execute", new Set(["client", "local"]));
		const resolver = new TypeScriptReferenceIdentity(
			{
				source_file: consumer,
				project_root: root,
				source_files: source_file_map_cache.for_map(source_files),
				source_io: fixture.source_io(root, texts),
				path_adapter: new NodePathAdapter(),
				declaration_predicates: new DeclarationPredicates(
					new ConstructorRules(ast_adapters, new ConstructorExpressionRules(ast_adapters)),
					new ConstructorExpressionRules(ast_adapters),
					ast_adapters,
				),
				declaration_names: new TypeScriptInstanceBindingNames(ast_adapters),
			},
			ast_adapters,
			ast_adapters.compiler.modifiers,
		);
		const identity = {
			client: resolver.method_reference(fixture.required_property_access(accesses, "client"), "Service"),
			local: resolver.method_reference(fixture.required_property_access(accesses, "local"), "Service"),
		};

		expect(identity).toEqual({
			client: { name: "execute", target_file: "first.ts" },
			local: { name: "execute", target_file: "second.ts" },
		});
	});
});
