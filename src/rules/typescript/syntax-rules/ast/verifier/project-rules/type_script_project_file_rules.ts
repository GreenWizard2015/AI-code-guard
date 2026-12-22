import { TYPESCRIPT_LANGUAGE } from "src/constants";
import type { SourceFileMapResolverCacheContract } from "src/core/project-source/types";
import { NodePlatformAdapter } from "src/node_platform_adapter";
import { ProjectTestTargetImportPaths } from "src/linting/test-target-imports/project_test_target_import_paths";
import { PythonImportFileIndex } from "src/core/python_import_file_index";
import { TestFileViolationCollector } from "src/linting/test_file_violation_collector";
import type { ProjectSourceAnalysisOptionsContract } from "src/project_analysis_types";
import type { ViolationContract } from "src/reporting_protocols";
import { DirectoryRules } from "src/rules/directory_rules";
import type {
	ProjectRuleResultCacheContract,
	TypeScriptProjectFileRuleDispatch,
	TypeScriptProjectFileRulesContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/project-rules/types";
import type { TestFileViolationCollectorContract } from "src/testing_protocols";
import type {
	DirectoryRuleContext,
	ProjectViolationsByFile,
	TypeScriptProjectTestRules,
} from "src/typescript_analysis_types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _project test policy_, _directory structure policy_. **/
export class TypeScriptProjectFileRules implements TypeScriptProjectFileRulesContract {
	private readonly _test_rule_cache: WeakMap<ProjectSourceAnalysisOptionsContract, TypeScriptProjectTestRules>;
	private readonly _directory_rule_cache: ProjectRuleResultCacheContract;
	private readonly _source_map_cache: SourceFileMapResolverCacheContract;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _project test target collector_. **/
	private test_collector(
		scope: ProjectSourceAnalysisOptionsContract,
		source_paths: readonly string[],
	): TestFileViolationCollectorContract {
		return new TestFileViolationCollector(
			{
				import_resolver: new ProjectTestTargetImportPaths({
					root: scope.root(),
					context: scope.context(),
					map_cache: this._source_map_cache,
					import_index: new PythonImportFileIndex(this._path_adapter),
					path_adapter: this._path_adapter,
					ast_adapters: this._ast_adapters,
				}),
				source_paths,
				project_root: scope.root(),
				source_io: scope.context().source_io(),
				path_adapter: this._path_adapter,
				ast_adapters: {
					declarations: this._ast_adapters.declarations,
					expressions: this._ast_adapters.expressions,
					module_bindings: this._ast_adapters.module_analysis.module_bindings,
					traversal: this._ast_adapters.compiler.traversal,
					source_files: this._ast_adapters.compiler.source_files,
				},
			},
		);
	}

	/** Responsibilities: _project test rule preparation_. **/
	private test_rules(scope: ProjectSourceAnalysisOptionsContract): TypeScriptProjectTestRules {
		const cached = this._test_rule_cache.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const sources = new Map(
			scope.context().files().map((source) => [source.relative_path, source] as const),
		);
		const source_paths = [...sources.keys()];
		const collector = this.test_collector(scope, source_paths);
		const prepared = { collector, sources };
		this._test_rule_cache.set(scope, prepared);
		return prepared;
	}

	/** Responsibilities: _directory violation grouping_. **/
	private directory_rule_group(directory_context: DirectoryRuleContext): ProjectViolationsByFile {
		const { analysis, files, owner } = directory_context;
		const sources = files.map((path) => [path, analysis.context().source_record(path)] as const);
		const rules = new DirectoryRules(
			analysis.file_io(),
			analysis.context().source_io(),
			this._path_adapter,
			new NodePlatformAdapter(),
		);
		const violations = rules.collect_directory_violations(
			files,
			analysis.root(),
			new Map(sources.map(([path, source]) => [path, source.normalized_ast.source.classes] as const)),
			new Map(sources.map(([path, source]) => [path, source.normalized_ast] as const)),
			analysis.directory_files(),
		);
		return new Map([[owner.relative_path, violations]]);
	}

	/** Responsibilities: _directory violation selection_. **/
	private collect_directory_violations(rule_scope: ProjectSourceAnalysisOptionsContract): ProjectViolationsByFile {
		const selected_files = new Set(rule_scope.directory_files().files);
		const owner = rule_scope
			.context()
			.files()
			.find((candidate) => {
				if (candidate.language !== TYPESCRIPT_LANGUAGE || !selected_files.has(candidate.absolute_path)) {
					return false;
				}
				return !rule_scope.ignored_files().has(candidate.absolute_path);
			});
		if (owner === undefined) {
			return new Map();
		}
		const files = rule_scope.directory_files().files.filter((path) => !rule_scope.ignored_files().has(path));
		return this.directory_rule_group({ analysis: rule_scope, owner, files });
	}

	/** Responsibilities: _project rule cache initialization_. **/
	public constructor(
		directory_rule_cache: ProjectRuleResultCacheContract,
		source_map_cache: SourceFileMapResolverCacheContract,
		path_adapter: NodePathAdapterProtocol,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._test_rule_cache = new WeakMap();
		this._directory_rule_cache = directory_rule_cache;
		this._source_map_cache = source_map_cache;
		this._path_adapter = path_adapter;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _directory structure policy reporting_. **/
	public append_directory_rules(directory_dispatch: TypeScriptProjectFileRuleDispatch): void {
		const { verification: request, analysis } = directory_dispatch;
		const file = request.context.state().source.file;
		const violations = this._directory_rule_cache
			.grouped(analysis, TypeScriptProjectFileRules.name, () => this.collect_directory_violations(analysis))
			.get(file);
		if (violations === undefined) {
			return;
		}
		for (const violation of violations) {
			request.context.append_violation(violation);
		}
	}

	/** Responsibilities: _project test target reporting_. **/
	public append_test_rules(test_dispatch: TypeScriptProjectFileRuleDispatch): void {
		const { verification: request, analysis: scope } = test_dispatch;
		const file = request.context.state().source.file;
		const prepared = this.test_rules(scope);
		const source = prepared.sources.get(file);
		if (source === undefined) {
			return;
		}
		const violations: ViolationContract[] = [];
		prepared.collector.append(violations, source, file, scope.root(), request.context.state().analysis.stage_timer);
		for (const violation of violations) {
			request.context.append_violation(violation);
		}
	}
}
