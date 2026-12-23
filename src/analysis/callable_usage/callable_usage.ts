import { CallableSourceAnalysis } from "src/analysis/callable_usage/callable_source_analysis";
import { CallableUsageStateCollection } from "src/analysis/callable_usage/callable_usage_state_collection";
import type { CallableUsageSourceGroups } from "src/analysis/callable_usage/types";
import type { CallableDefinition, ParsedFile } from "src/analysis/metrics/types";
import type { CallableSourceImportScopeContract } from "src/analysis_protocols";
import { CODING_LINT_PATH_PREFIX } from "src/constants";
import { TEST_PATH_SUFFIXES } from "src/constants";
import type { PythonCallableReferenceTargetMapperContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { CallableUsageAnalysisOptions, CallableUsageCollectorState } from "src/contracts/types/composition_types";
import { CallableViolationCollector } from "src/linting/orchestration/runtime/global-analysis/callable-usage/callable_violation_collector";
import { CallableSourceImportScope } from "src/linting/orchestration/runtime/global-analysis/callable-usage/ownership/callable_source_import_scope";
import { PythonCallableReferenceTargetMapper } from "src/linting/orchestration/runtime/global-analysis/callable-usage/reference-matching/python_callable_reference_target_mapper";
import type { ViolationContract } from "src/reporting_protocols";
import type { TestPathSyntaxContract } from "src/shared_services_protocols";
import type { LintStageTimerContract } from "src/shared_services_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TestPathSyntax } from "src/test_path_syntax";
import type { NormalizedAstFile } from "src/types";
import { TestPathKind } from "src/types";

/** Responsibilities: _callable usage analysis_, _timed state collection_. **/
export class CallableUsage {
	private readonly _sources: readonly LintSourceRecordData[];
	private readonly _python_reference_mapper: PythonCallableReferenceTargetMapperContract;
	private readonly _source_import_scope: CallableSourceImportScopeContract;
	private readonly _test_path_syntax: TestPathSyntaxContract;
	private readonly _stage_timer: LintStageTimerContract;

	/** Responsibilities: _Python callable reference normalization_. **/
	private source_ast(source: LintSourceRecordData): NormalizedAstFile {
		if (source.language === "python") {
			return this._stage_timer.measure("global-analysis.callable-usage.python-reference-targets", () =>
				this._python_reference_mapper.map_source(source),
			);
		}
		return source.normalized_ast;
	}

	/** Responsibilities: _parsed callable source records_. **/
	private parsed_files(): ParsedFile[] {
		return this._stage_timer.measure("global-analysis.callable-usage.parsed-files", () =>
			this._sources.map((source) => {
				const ast = this.source_ast(source);
				return {
					file: source.relative_path,
					absolute_file: source.absolute_path,
					imports: this._source_import_scope.imports_for(source.absolute_path),
					ast,
					reference_aliases: ast.references.reference_aliases,
				};
			}),
		);
	}

	/** Responsibilities: _callable source grouping_. **/
	private source_groups(parsed_sources: readonly ParsedFile[]): CallableUsageSourceGroups {
		const test_files = parsed_sources.filter((file) =>
			this._test_path_syntax.classify(file.file).has(TestPathKind.TestFile),
		);
		const production_files = parsed_sources.filter(
			(file) => !this._test_path_syntax.classify(file.file).has(TestPathKind.TestFile),
		);
		return { test_files, production_files };
	}

	/** Responsibilities: _production inheritance classification_. **/
	private classified_production_files(inheritance_sources: readonly ParsedFile[]): ParsedFile[] {
		const sources = inheritance_sources.map((file) => new CallableSourceAnalysis(file));
		const classes_by_file = new Map<string, ReadonlySet<string>>();
		for (const source of sources) {
			const class_names = new Set<string>();
			for (const node of source._declarations.classes) {
				class_names.add(node.identity.name);
			}
			classes_by_file.set(source._file.absolute_file, class_names);
		}
		return sources.map((source) => source.with_external_bases(classes_by_file, this._source_import_scope));
	}

	/** Responsibilities: _project callable definition collection_. **/
	private callable_definitions(definition_sources: readonly ParsedFile[]): CallableDefinition[] {
		const definitions: CallableDefinition[] = [];
		for (const file of definition_sources) {
			if (file.file.startsWith(CODING_LINT_PATH_PREFIX)) {
				continue;
			}
			const source = new CallableSourceAnalysis(file);
			definitions.push(...source.function_definitions());
			definitions.push(...source.method_definitions());
		}
		return definitions;
	}

	/** Responsibilities: _callable usage project initialization_. **/
	public constructor(options: CallableUsageAnalysisOptions) {
		this._sources = options.sources;
		this._source_import_scope = new CallableSourceImportScope(options.project_files, options.project_source_scanner);
		this._python_reference_mapper = new PythonCallableReferenceTargetMapper(
			options.project_root,
			options.import_context,
			options.source_asts,
			options.path_adapter,
		);
		this._test_path_syntax = new TestPathSyntax(TEST_PATH_SUFFIXES);
		this._stage_timer = options.stage_timer;
	}

	/** Responsibilities: _callable usage state construction_. **/
	public collect_state(): CallableUsageCollectorState {
		const parsed_files = this.parsed_files();
		const source_groups = this.source_groups(parsed_files);
		const classified_production_files = this._stage_timer.measure("global-analysis.callable-usage.external-bases", () =>
			this.classified_production_files(source_groups.production_files),
		);
		const definitions = this._stage_timer.measure("global-analysis.callable-usage.definitions", () =>
			this.callable_definitions(source_groups.production_files),
		);
		const state_collection = new CallableUsageStateCollection({
			production_files: classified_production_files,
			test_files: source_groups.test_files,
			definitions,
		});
		const analysis = this._stage_timer.measure("global-analysis.callable-usage.indexes", () =>
			state_collection.analysis_state(),
		);
		return state_collection.collector_state(analysis);
	}

	/** Responsibilities: _collection timed callable usage_. **/
	public collect_timed_usage(): ViolationContract[] {
		const state = this._stage_timer.measure("global-analysis.callable-usage.state", () => this.collect_state());
		const collector = new CallableViolationCollector(state);
		return this._stage_timer.measure("global-analysis.callable-usage.violation-collection", () =>
			collector.collect_all(),
		);
	}
}
