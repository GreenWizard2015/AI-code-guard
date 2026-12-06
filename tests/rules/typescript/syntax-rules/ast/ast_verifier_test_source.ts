import { resolve } from "node:path";
import { TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { LintStageTimer } from "src/lint_stage_timer";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { AstPropertySourceIndexCache } from "src/model/ast/ast_property_source_index_cache";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { TypeScriptModuleExportsContract } from "src/module-resolution/types";
import { ResolvedTypeScriptDeclarationKind } from "src/module-resolution/types";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ProjectNames } from "src/project_analysis_types";
import type { LintSourceRecordData } from "src/source_types";
import type { RuleContextState, TypeScriptRuleScopeContract } from "src/types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ASTVerifierTestProjectNames } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_project_names";
import type { ASTVerifierTestSourceSnapshot } from "tests/rules/typescript/syntax-rules/ast/types";
import type ts from "typescript";

/** Responsibilities: _test fixture ownership_, _rule context state_. **/
export class ASTVerifierTestSource {
	private readonly _snapshot: ASTVerifierTestSourceSnapshot;
	private readonly _project_names: readonly ProjectNames[];
	private readonly _rule_scope: TypeScriptRuleScopeContract;
	private readonly _stage_timer: LintStageTimer;
	private readonly _source_index: AstPropertySourceIndexCache;
	private readonly _source_resolver: LintSourceRecordData["source_resolver"];
	private readonly _module_resolver: TypeScriptModuleExportsContract;

	/** Responsibilities: _source dependency initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		project_names: readonly ProjectNames[],
		rule_scope: TypeScriptRuleScopeContract,
	) {
		const map_cache = new SourceFileMapCache();
		const ast_file = new TypeScriptAstFile(source_file.fileName, source_file.text);
		const prepared_source_file = ast_file.source_file_node();
		const traversal = new TypeScriptAstTraversal(prepared_source_file);
		const source_record: LintSourceRecordData = {
			absolute_path: resolve(prepared_source_file.fileName),
			relative_path: prepared_source_file.fileName,
			file_name: new LintFileName(prepared_source_file.fileName),
			text: prepared_source_file.text,
			normalized_ast: ast_file.normalized(),
			language: TYPESCRIPT_LANGUAGE,
			typescript_ast: ast_file,
			source_resolver: map_cache.for_map(new Map()),
			traversal,
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		};
		this._snapshot = {
			ast_file,
			map_cache,
			source_file: prepared_source_file,
			source_record,
			traversal,
		};
		this._project_names = project_names;
		this._rule_scope = rule_scope;
		this._stage_timer = new LintStageTimer();
		this._source_index = new AstPropertySourceIndexCache();
		this._source_resolver = map_cache.for_map(new Map());
		this._module_resolver = {
			module_symbol: () => "",
			resolve: (reference) => reference,
			symbol_kind: () => ResolvedTypeScriptDeclarationKind.Other,
		};
	}

	/** Responsibilities: _source snapshot access_. **/
	public snapshot(): ASTVerifierTestSourceSnapshot {
		return this._snapshot;
	}

	/** Responsibilities: _rule context state projection_. **/
	public state(): RuleContextState {
		const source = this._snapshot;
		const project_name_analysis = new ASTVerifierTestProjectNames(source.source_record);
		const derived_names = project_name_analysis.names();
		const project_names = this._project_names.at(-1) ?? derived_names;
		return {
			source: {
				file: source.source_file.fileName,
				source_file: source.source_file,
				normalized_ast: source.source_record.normalized_ast,
				test_file: false,
				path_kinds: new Set(),
			},
			project: {
				project_names,
				rule_scope: this._rule_scope,
			},
			analysis: {
				stage_timer: this._stage_timer,
				traversal: source.traversal,
				source_resolver: this._source_resolver,
				module_resolver: this._module_resolver,
				source_index: this._source_index,
			},
		};
	}

	/** Responsibilities: _lint source AST projection_. **/
	public source_ast(): SourceFileAst {
		const source = this._snapshot;
		return new SourceFileAst({
			file: source.source_record.relative_path,
			text: source.source_record.text,
			normalized_ast: source.source_record.normalized_ast,
			source_file: source.source_file,
			source_resolver: source.source_record.source_resolver,
			traversal: source.traversal,
			precomputed_rule_results: source.source_record.precomputed_rule_results,
		});
	}
}
