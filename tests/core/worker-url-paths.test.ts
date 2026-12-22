import { describe, expect, test } from "@jest/globals";
import { WorkerUrlPaths } from "src/core/worker_url_paths";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { WorkerUrlPathsTestFixture } from "tests/core/worker_url_paths_test_fixture";

/** Responsibilities: _worker URL path analysis tests_. **/
describe("WorkerUrlPaths", () => {
	test("reads static URL arguments returned by a selector function", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const adapters = adapter_factory.dependencies();
		const worker_url_paths = new WorkerUrlPaths(adapters.typescript);
		const fixture = new WorkerUrlPathsTestFixture();
		const paths = fixture.paths_for(
			'function worker() { return new URL("/worker.js", import.meta.url); } worker();',
			worker_url_paths,
		);
		expect(paths).toEqual(["/worker.js"]);
	});

	test("reads template paths returned by a class selector method", () => {
		const adapter_factory = new TypeScriptAstAdapters();
		const adapters = adapter_factory.dependencies();
		const worker_url_paths = new WorkerUrlPaths(adapters.typescript);
		const fixture = new WorkerUrlPathsTestFixture();
		const paths = fixture.paths_for(
			"class WorkerFactory { create() { return `/workers/${name}.js`; } } this.create();",
			worker_url_paths,
		);
		expect(paths).toEqual(["/workers/.js"]);
	});
});
