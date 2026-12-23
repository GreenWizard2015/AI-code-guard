import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";

import { describe, expect, test } from "@jest/globals";
import { LintRunConfiguration } from "src/core/lint_run_configuration";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TypeScriptSourceFileCache } from "src/core/type_script_source_file_cache";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { NodeFileIO } from "src/io/node_file_io";
import { SourceText } from "src/io/source_text";
import { NodePathAdapter } from "src/node_path_adapter";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import { DynamicRuntimeUsage } from "src/rules/typescript/syntax-rules/runtime/dynamic-members/dynamic_runtime_usage";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { PROJECT_ROOT } from "tests/core/constants";
import { FixtureAstMapper } from "tests/core/fixture_ast_mapper";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { TestFixture } from "tests/core/test-fixture";

describe("dynamic runtime alias analysis", () => {
	test("activates only for source forms handled by the rule", () => {
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rule = new DynamicRuntimeUsage(
			new TypeScriptObjectAliasDeclarationIndex(ast_adapter_factory.dependencies()),
			new TypeScriptExpressionNames(),
			new TypeScriptStaticExpressionScopeIndex(ast_adapters.typescript),
			ast_adapters,
		);
		const samples = [
			{ source: "const value = 1;", active: false },
			{ source: "Reflect.get(target, key);", active: true },
			{ source: "Reflec\\u0074.get(target, key);", active: true },
			{ source: "new Proxy(target, handler);", active: true },
			{ source: "new Pr\\u006fxy(target, handler);", active: true },
			{ source: "Object.hasOwn(target, key);", active: true },
			{ source: "Obje\\u0063t.hasOwn(target, key);", active: true },
			{ source: "function read(key: string) { return target[key]; }", active: true },
			{ source: "const ReflectiveWrapper = 1;", active: false },
			{ source: "const ProxyFactory = 1;", active: false },
			{ source: "const ObjectWrapper = 1;", active: false },
		];
		const results = samples.map(({ source }) => rule.active_for(source));
		expect(results).toEqual(samples.map(({ active }) => active));
	});

	test("detects escaped runtime global names in production lint", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"escaped-reflect.ts": 'Reflec\\u0074.get(target, "reflect");',
				"escaped-proxy.ts": "new Pr\\u006fxy(target, handler);",
				"escaped-object.ts": 'Obje\\u0063t.hasOwn(target, "object");',
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const findings = violations.filter((item) => item.rule_id() === "typescript-dynamic-runtime-usage");

		expect({
			reflect: findings.some((item) => item.file() === "escaped-reflect.ts"),
			proxy: findings.some((item) => item.file() === "escaped-proxy.ts"),
			object: findings.some((item) => item.file() === "escaped-object.ts"),
			count: findings.length,
		}).toEqual({ reflect: true, proxy: true, object: true, count: 3 });
	});

	test("detects runtime APIs through saved and spread object aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const count = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: PROJECT_ROOT,
				}),
				{
					"spread.ts": [
						"const reflect_source = { Reflect };",
						"const { Reflect: spread_reflect_alias } = { ...reflect_source };",
						'spread_reflect_alias.get(target, "spread");',
					].join("\n"),
					"chain.ts": [
						"const reflect_source = { Reflect };",
						"const chained_source = { ...reflect_source };",
						"const { Reflect: chained_reflect_alias } = { ...chained_source };",
						'chained_reflect_alias.get(target, "chained");',
					].join("\n"),
					"proxy.ts": [
						"const proxy_source = { Proxy };",
						"const { Proxy: spread_proxy_alias } = { ...proxy_source };",
						"new spread_proxy_alias(target, handler);",
					].join("\n"),
					"assigned.ts": [
						"let reflect_source;",
						"reflect_source = { Reflect };",
						"const { Reflect: assigned_reflect_alias } = { ...reflect_source };",
						'assigned_reflect_alias.get(target, "assigned");',
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "typescript-dynamic-runtime-usage").length;
		expect(count).toBe(4);
	});

	test("detects dynamic runtime APIs through members, arrays, objects, and typed keys", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const findings = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: PROJECT_ROOT,
				}),
				{
					"members.ts": [
						"const reflect_holder = { Reflect };",
						'reflect_holder.Reflect.get(target, "member");',
						'reflect_holder["Reflect"].get(target, "element");',
					].join("\n"),
					"properties.ts": [
						"const runtime = { reflect: Reflect, proxy: Proxy };",
						'runtime.reflect.get(target, "value");',
						"new runtime.proxy(target, handler);",
						"const object_api = { own: Object.hasOwn };",
						'object_api.own({}, "value");',
					].join("\n"),
					"array.ts": "const runtimes = [Reflect];\nruntimes[0].get({}, 'value');",
					"object-values.ts": [
						"const runtime = { Reflect, Proxy };",
						'const methods = [runtime["Reflect"], runtime["Proxy"]];',
						'methods[0].get(target, "value");',
						"new methods[1](target, handler);",
					].join("\n"),
					"typed-key.ts": [
						"type RuntimeKey = 'get' | 'set';",
						"declare const key: RuntimeKey;",
						"Reflect[key](target, 'value');",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "typescript-dynamic-runtime-usage");
		expect({
			count: findings.length,
			typed_key_reported: findings.some((item) => item.file() === "typed-key.ts"),
			object_values_line_two_count: findings.filter(
				(item) => item.file() === "object-values.ts" && item.line() === 2,
			).length,
		}).toEqual({ count: 9, typed_key_reported: true, object_values_line_two_count: 2 });
	});

	test("resolves runtime aliases from enclosing lexical scopes", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const count = fixture
			.with_lint_request(
				new LintRunConfiguration({
					source_io: new SourceText(),
					file_io: new NodeFileIO(process.cwd()),
					ts_source_cache: new TypeScriptSourceFileCache(),
					python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
					worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
					project_context_adapters: project_context_adapters_1,
					reporting_root: PROJECT_ROOT,
				}),
				{
					"nested-scope.ts": [
						"function outer() {",
						"  const runtime = { Reflect };",
						"  function inner() {",
						'    runtime.Reflect.get(target, "nested");',
						"  }",
						"}",
					].join("\n"),
				},
				(production_lint_configuration, options, mode) =>
					production_lint_configuration.lint_report(options, mode).report.violations,
			)
			.filter((item) => item.rule_id() === "typescript-dynamic-runtime-usage").length;
		expect(count).toBe(1);
	});

	test("detects runtime APIs through array aliases", () => {
		const adapter_fixture_1 = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const project_context_adapters_1 = adapter_fixture_1.adapters();
		const fixture = new TestFixture(new FixtureAstMapper(), new ProjectContextAdapterAssembly());
		const all_violations = fixture.with_lint_request(
			new LintRunConfiguration({
				source_io: new SourceText(),
				file_io: new NodeFileIO(process.cwd()),
				ts_source_cache: new TypeScriptSourceFileCache(),
				python_import_index: new PythonImportFileIndex(new NodePathAdapter()),
				worker_url_paths: new WorkerUrlPaths(project_context_adapters_1.typescript_ast_adapters.typescript),
				project_context_adapters: project_context_adapters_1,
				reporting_root: PROJECT_ROOT,
			}),
			{
				"runtime-arrays.ts": [
					"const reflect_methods = [Reflect];",
					'reflect_methods[0].get(target, "reflect");',
					"const proxy_methods = [Proxy];",
					"new proxy_methods[0](target, handler);",
				].join("\n"),
			},
			(production_lint_configuration, options, mode) =>
				production_lint_configuration.lint_report(options, mode).report.violations,
		);
		const dynamic_violations = all_violations.filter((item) => item.rule_id() === "typescript-dynamic-runtime-usage");
		expect(dynamic_violations.length).toBe(2);
	});
});
