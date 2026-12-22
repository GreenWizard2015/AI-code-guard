import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { LintStageTimer } from "src/lint_stage_timer";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import type { RuleContextState, TypeScriptRuleScopeContract } from "src/linting/types";
import { AstPropertySourceIndexCache } from "src/model/ast/ast_property_source_index_cache";
import type { ProjectNames } from "src/project_analysis_types";
import type { AstPropertyBindingIndexContract } from "src/source_protocols";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptModuleExportsContract } from "src/type_script_module_protocols";
import { ResolvedTypeScriptDeclarationKind } from "src/type_script_module_protocols";
import { ASTVerifierTestProjectNames } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_project_names";
import { ASTVerifierTestSourceSnapshotFactory } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_source_snapshot_factory";
import type { ASTVerifierTestSourceSnapshot } from "tests/rules/typescript/syntax-rules/ast/types";
import type ts from "typescript";

/** Responsibilities: _test fixture ownership_, _rule context state_. **/
export class ASTVerifierTestSource {
	private readonly _input_source_file: ts.SourceFile;
	private readonly _project_names: readonly ProjectNames[];
	private readonly _rule_scope: TypeScriptRuleScopeContract;
	private readonly _map_cache: SourceFileMapCache;
	private readonly _stage_timer: LintStageTimer;
	private readonly _source_index: AstPropertySourceIndexCache;
	private readonly _source_resolver: LintSourceRecordData["source_resolver"];
	private readonly _module_resolver: TypeScriptModuleExportsContract;

	/** Responsibilities: _source dependency initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		project_names: readonly ProjectNames[],
		rule_scope: TypeScriptRuleScopeContract,
		property_bindings: AstPropertyBindingIndexContract,
		map_cache: SourceFileMapCache,
		stage_timer: LintStageTimer,
		named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol,
	) {
		this._input_source_file = source_file;
		this._project_names = project_names;
		this._rule_scope = rule_scope;
		this._map_cache = map_cache;
		this._stage_timer = stage_timer;
		this._source_index = new AstPropertySourceIndexCache(property_bindings, named_declarations);
		this._source_resolver = this._map_cache.for_map(new Map());
		this._module_resolver = {
			module_symbol: () => "",
			resolve: (reference) => reference,
			symbol_kind: () => ResolvedTypeScriptDeclarationKind.Other,
		};
	}

	/** Responsibilities: _AST fixture snapshot creation_. **/
	public snapshot(): ASTVerifierTestSourceSnapshot {
		const snapshot_factory = new ASTVerifierTestSourceSnapshotFactory();
		return snapshot_factory.create(this._input_source_file, this._map_cache);
	}

	/** Responsibilities: _rule context state projection_. **/
	public state(snapshot: ASTVerifierTestSourceSnapshot): RuleContextState {
		const source = snapshot;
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
	public source_ast(snapshot: ASTVerifierTestSourceSnapshot): SourceFileAst {
		const source = snapshot;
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
