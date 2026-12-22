import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { NodePathAdapter } from "src/node_path_adapter";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ProjectContextAdapterFixture } from "tests/core/project_context_adapter_fixture";
import { describe, expect, test } from "@jest/globals";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptProjectResolution } from "src/focused/type_module_resolution/type_script_project_resolution";

describe("TypeScript source-record cache configuration identity", () => {
	test("changes identity when a project alias changes", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const root = "/virtual/source-record-cache";
		const alias_pattern = ["alias", "*"].join("/");
		const first_target = ["first", "*"].join("/");
		const second_target = ["second", "*"].join("/");
		const first_source_io = new InMemoryProjectSourceIO(
			new Map([
				[
					`${root}/tsconfig.json`,
					JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { [alias_pattern]: [first_target] } } }),
				],
			]),
			adapters.node_path_adapter,
		);
		const changed_source_io = new InMemoryProjectSourceIO(
			new Map([
				[
					`${root}/tsconfig.json`,
					JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { [alias_pattern]: [second_target] } } }),
				],
			]),
			adapters.node_path_adapter,
		);
		const first = new TypeScriptProjectResolution(
			root,
			first_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);
		const changed = new TypeScriptProjectResolution(
			root,
			changed_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);

		expect(changed.configuration_identity()).not.toBe(first.configuration_identity());
	});

	test("keeps identity stable while project configuration stays unchanged", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const root = "/virtual/source-record-cache";
		const alias_pattern = ["alias", "*"].join("/");
		const first_target = ["first", "*"].join("/");
		const config = JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { [alias_pattern]: [first_target] } } });
		const first_source_io = new InMemoryProjectSourceIO(
			new Map([[`${root}/tsconfig.json`, config]]),
			adapters.node_path_adapter,
		);
		const second_source_io = new InMemoryProjectSourceIO(
			new Map([[`${root}/tsconfig.json`, config]]),
			adapters.node_path_adapter,
		);
		const first = new TypeScriptProjectResolution(
			root,
			first_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);
		const second = new TypeScriptProjectResolution(
			root,
			second_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);

		expect(second.configuration_identity()).toBe(first.configuration_identity());
	});

	test("keeps identity stable when project source files change", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const root = "/virtual/source-record-cache";
		const first_source_io = new InMemoryProjectSourceIO(
			new Map([[`${root}/dependency.ts`, "export const value = true;\n"]]),
			adapters.node_path_adapter,
		);
		const changed_source_io = new InMemoryProjectSourceIO(
			new Map([[`${root}/dependency.ts`, "export const value = false;\n"]]),
			adapters.node_path_adapter,
		);
		const first = new TypeScriptProjectResolution(
			root,
			first_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);
		const changed = new TypeScriptProjectResolution(
			root,
			changed_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);

		expect(changed.configuration_identity()).toBe(first.configuration_identity());
	});

	test("keeps identity stable when a runtime re-export changes", () => {
		const adapter_fixture = new ProjectContextAdapterFixture(
			new NodeCryptoAdapter(),
			new NodePathAdapter(),
			new TypeScriptAstAdapters(),
		);
		const adapters = adapter_fixture.adapters();
		const root = "/virtual/source-record-cache";
		const runtime_file = `${root}/bridge.mjs`;
		const first_source_io = new InMemoryProjectSourceIO(
			new Map([[runtime_file, 'export { run } from "./first.js";']]),
			adapters.node_path_adapter,
		);
		const changed_source_io = new InMemoryProjectSourceIO(
			new Map([[runtime_file, 'export { run } from "./second.js";']]),
			adapters.node_path_adapter,
		);
		const first = new TypeScriptProjectResolution(
			root,
			first_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);
		const changed = new TypeScriptProjectResolution(
			root,
			changed_source_io,
			adapters.node_path_adapter,
			adapters.typescript_ast_adapters.typescript,
		);

		expect(changed.configuration_identity()).toBe(first.configuration_identity());
	});
});
