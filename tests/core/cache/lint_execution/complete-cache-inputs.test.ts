import { join } from "node:path";
import { describe, expect, test } from "@jest/globals";
import { LintExecutionCacheContext } from "src/core/cache/lint_execution/lint_execution_cache_context";
import { LintExecutionCacheLookup } from "src/core/cache/lint_execution/lint_execution_cache_lookup";
import { ProjectSourceSnapshot } from "src/core/cache/lint_execution/snapshots/project_source_snapshot";
import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { ProjectTextSnapshot } from "src/core/project-context/project_text_snapshot";
import { LintStageTimer } from "src/lint_stage_timer";
import { NodePathAdapter } from "src/node_path_adapter";
import type { CliOptions } from "src/task_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { InMemoryFileIO } from "tests/bridge/ts/core/cache/in_memory_file_io";
import { CompleteCacheFixture } from "tests/bridge/ts/core/complete-cache-fixture";

describe("complete cache input validation", () => {
	test("reuses unchanged inputs", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const context = new LintExecutionCacheContext(fixture.cache_context_options(new Map(), fixture._analysis_identity));
		const cache = context.lint_cache();
		cache.write({ files: [fixture._file], violations: [] });
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const result = lookup.reusable_inputs(fixture._options);
		expect({ available: result.available, inputs: result.value }).toEqual({ available: true, inputs: fixture._inputs });
	});

	test("invalidates input reuse when entry files change", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const context = new LintExecutionCacheContext(fixture.cache_context_options(new Map(), fixture._analysis_identity));
		context.lint_cache().write({ files: [fixture._file], violations: [] });
		const options: CliOptions = {
			...fixture._options,
			project: { ...fixture._options.project, entry_files: [fixture._file] },
		};
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const result = lookup.reusable_inputs(options);
		expect(result.available).toBe(false);
	});

	test("reuses cache selections when entry and ignored directory order changes", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const other_entry = join(fixture.root, "other.ts");
		fixture.write_source(other_entry, "export const other = 2;\n");
		const initial_options: CliOptions = {
			...fixture._options,
			project: {
				...fixture._options.project,
				entry_files: [fixture._file, other_entry],
				ignored_directories: ["generated", "coverage"],
			},
		};
		const initial_context = new LintExecutionCacheContext({
			...fixture.cache_context_options(new Map(), fixture._analysis_identity),
			options: initial_options,
		});
		initial_context.lint_cache().write({ files: [fixture._file], violations: [] });
		const reordered_options: CliOptions = {
			...initial_options,
			project: {
				...initial_options.project,
				entry_files: [other_entry, fixture._file],
				ignored_directories: ["coverage", "generated"],
			},
		};
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const reordered_inputs = lookup.reusable_inputs(reordered_options);
		const reordered_context = new LintExecutionCacheContext({
			...fixture.cache_context_options(new Map(), fixture._analysis_identity),
			options: reordered_options,
		});
		const cached_result = reordered_context.lint_cache().cached_result();

		expect({
			input_selection_reused: reordered_inputs.available,
			identity_is_equivalent: initial_context.cache_state().identity === reordered_context.cache_state().identity,
			cached_result_reused: cached_result.available,
		}).toEqual({ input_selection_reused: true, identity_is_equivalent: true, cached_result_reused: true });
	});

	test("reuses analysis identity when only report selection options change", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const original_context = new LintExecutionCacheContext(
			fixture.cache_context_options(new Map(), fixture._analysis_identity),
		);
		const original = original_context.cache_state();
		const report_options: CliOptions = {
			...fixture._options,
			task: {
				...fixture._options.task,
				batch_size: fixture._options.task.batch_size + 1,
			},
		};
		const report_only_context = new LintExecutionCacheContext({
			...fixture.cache_context_options(new Map(), fixture._analysis_identity),
			options: report_options,
		});
		const report_only = report_only_context.cache_state();

		expect(report_only.identity).toBe(original.identity);
	});

	test("keeps unrelated files out of the lint result identity", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const before_context = new LintExecutionCacheContext(
			fixture.cache_context_options(new Map(), fixture._analysis_identity),
		);
		const before = before_context.cache_state();
		before_context.lint_cache().write({ files: [fixture._file], violations: [] });
		const unrelated_file = `${fixture.root}/untracked.dat`;
		fixture._file_io.file(unrelated_file).write_text("not part of the lint snapshot\n");
		const after_context = new LintExecutionCacheContext(
			fixture.cache_context_options(new Map(), fixture._analysis_identity),
		);
		const after = after_context.cache_state();
		const cached_result = after_context.lint_cache().cached_result();

		expect({
			identity_is_stable: after.identity === before.identity,
			unrelated_file_is_fingerprinted: after.fingerprints.some((fingerprint) => fingerprint.file === unrelated_file),
			topology_remains_available_for_input_rediscovery: after.directories.length > 0,
			cached_findings_remain_reusable: cached_result.available,
		}).toEqual({
			identity_is_stable: true,
			unrelated_file_is_fingerprinted: false,
			topology_remains_available_for_input_rediscovery: true,
			cached_findings_remain_reusable: true,
		});
	});

	test("invalidates input reuse when ignore files change", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const context = new LintExecutionCacheContext(fixture.cache_context_options(new Map(), fixture._analysis_identity));
		context.lint_cache().write({ files: [fixture._file], violations: [] });
		fixture.write_source(fixture._ignore_file, "coverage/\nlogs/\n");
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const result = lookup.reusable_inputs(fixture._options);
		expect(result.available).toBe(false);
	});
	test("reuses unchanged absent ignore inputs and invalidates when one appears", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const absent_global_ignore = "/virtual/user/.gitignore_global";
		const inputs = { ...fixture._inputs, ignore_files: [...fixture._inputs.ignore_files, absent_global_ignore] };
		const initial = new LintExecutionCacheContext({
			...fixture.cache_context_options(new Map(), fixture._analysis_identity),
			inputs,
		});
		initial.lint_cache().write({ files: [fixture._file], violations: [] });
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const unchanged = lookup.reusable_inputs(fixture._options);
		fixture.write_source(absent_global_ignore, "module.ts\n");
		const present = lookup.reusable_inputs(fixture._options);

		expect({ unchanged: unchanged.available, invalidated_after_creation: present.available }).toEqual({
			unchanged: true,
			invalidated_after_creation: false,
		});
	});
	test("uses one captured compiler configuration for cache identity and analysis", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const snapshot = new ProjectSourceSnapshot(
			fixture.root,
			fixture._source_io,
			fixture._path_adapter,
			fixture._typescript,
		);
		const captured_texts = snapshot.source_texts(fixture._inputs);
		const captured_cache = new LintExecutionCacheContext(
			fixture.cache_context_options(captured_texts, fixture._analysis_identity),
		);
		const captured_state = captured_cache.cache_state();
		fixture.write_source(fixture._typescript_config_file, '{"compilerOptions":{"baseUrl":".","paths":{"@x":["a"]}}}\n');
		const current_texts = snapshot.source_texts(fixture._inputs);
		const current_cache = new LintExecutionCacheContext(
			fixture.cache_context_options(current_texts, fixture._analysis_identity),
		);
		const current_state = current_cache.cache_state();
		const text_snapshot = new ProjectTextSnapshot({
			repo_root: fixture.root,
			files: [fixture._file],
			ignore_files: [],
			provided_texts: captured_texts,
			configuration_snapshot_complete: true,
			stage_timer: new LintStageTimer(),
			virtual_project: false,
			source_io: fixture._source_io,
			path_adapter: fixture._path_adapter,
			typescript: fixture._typescript,
		});
		const analyzed_texts = text_snapshot.project_texts();

		expect({
			analysis_uses_captured_configuration: analyzed_texts.get(fixture._typescript_config_file),
			captured_config_is_fingerprinted: captured_state.fingerprints.some(
				(fingerprint) => fingerprint.file === fixture._typescript_config_file,
			),
			cache_identity_changes_for_updated_configuration: captured_state.identity !== current_state.identity,
		}).toEqual({
			analysis_uses_captured_configuration: '{"compilerOptions":{"baseUrl":"."}}\n',
			captured_config_is_fingerprinted: true,
			cache_identity_changes_for_updated_configuration: true,
		});
	});

	test("invalidates input reuse when a nested directory appears", () => {
		const fixture = new CompleteCacheFixture(
			new InMemoryFileIO(),
			new NodePathAdapter(),
			new NodeCryptoAdapter(),
			(() => {
				const adapter_factory = new TypeScriptAstAdapters();
				const dependencies = adapter_factory.dependencies();
				return dependencies.typescript;
			})(),
		);
		const context = new LintExecutionCacheContext(fixture.cache_context_options(new Map(), fixture._analysis_identity));
		context.lint_cache().write({ files: [fixture._file], violations: [] });
		fixture.create_nested_input();
		const lookup = new LintExecutionCacheLookup(
			fixture.root,
			fixture._file_io,
			fixture._path_adapter,
			fixture._crypto_adapter,
		);
		const result = lookup.reusable_inputs(fixture._options);
		expect(result.available).toBe(false);
	});
});
