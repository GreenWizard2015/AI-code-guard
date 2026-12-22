import { TYPESCRIPT_LANGUAGE } from "src/constants";
import type {
	RecoveredRuleContextInput,
	RecoveredSourceRecordInput,
} from "src/contracts/protocols/lint_runtime_protocols";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import type { SourceFileMapResolverCacheContract, SourceFileResolverContract } from "src/core/project-source/types";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import type { RecoveredSourceRuleContextContract, RuleContextContract } from "src/linting/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { ProjectNames } from "src/project_analysis_types";
import type { ProjectSourceIOContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _recovered source record construction_, _rule context assembly_. **/
export class RecoveredSourceRuleContext implements RecoveredSourceRuleContextContract {
	private readonly _project_names: ProjectNames;
	private readonly _map_cache: SourceFileMapResolverCacheContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _recovered module exports_. **/
	private module_exports(
		input: RecoveredRuleContextInput,
		source_resolver: SourceFileResolverContract,
		source_io: ProjectSourceIOContract,
	): TypeScriptModuleExportsContract {
		const exports_context = new TypeScriptModuleExportsContext({
			project_root: this._path_adapter.dirname(input.file),
			source_files: source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: this._path_adapter,
			typescript: this._ast_adapters.typescript,
		});
		return exports_context.module_exports();
	}

	/** Responsibilities: _recovered source context_. **/
	public constructor(
		project_names: ProjectNames,
		map_cache: SourceFileMapResolverCacheContract,
		path_adapter: NodePathAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._project_names = project_names;
		this._map_cache = map_cache;
		this._path_adapter = path_adapter;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _recovered source record construction_. **/
	public source_record_for(
		record_input: RecoveredSourceRecordInput,
		source_resolver: SourceFileResolverContract,
	): LintSourceRecordData {
		const source_file = record_input.recovered_ast.source_file_node();
		return {
			absolute_path: this._path_adapter.resolve(record_input.source_path),
			relative_path: record_input.source_path,
			file_name: new LintFileName(record_input.source_path),
			text: source_file.text,
			normalized_ast: record_input.recovered_ast.normalized(),
			language: TYPESCRIPT_LANGUAGE,
			typescript_ast: record_input.recovered_ast,
			source_resolver,
			traversal: record_input.recovered_traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
	}

	/** Responsibilities: _rule context construction_. **/
	public context_for(input: RecoveredRuleContextInput): RuleContextContract {
		const empty_sources = new Map<string, ts.SourceFile>();
		const source_resolver = this._map_cache.for_map(empty_sources);
		const source_io = new InMemoryProjectSourceIO(new Map(), this._path_adapter);
		const module_exports = this.module_exports(input, source_resolver, source_io);
		const record_input: RecoveredSourceRecordInput = {
			source_path: input.file,
			recovered_ast: input.ast_file,
			recovered_traversal: input.traversal,
		};
		const source_record = this.source_record_for(record_input, source_resolver);
		const runtime = new TypeScriptSourceRuleRuntime(
			source_record,
			this._project_names,
			module_exports,
			[source_record],
			this._ast_adapters,
		);
		return runtime.context_for_source(input.violations, input.ast_file.normalized(), input.stage_timer);
	}
}
