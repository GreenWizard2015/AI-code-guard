import type { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import type { LintStageTimer } from "src/lint_stage_timer";
import type { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import type { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ProjectNames } from "src/project_analysis_types";
import type { LintSourceRecordData } from "src/source_types";
import type ts from "typescript";

export type ASTVerifierTestContextInput = {
	readonly source_file: ts.SourceFile;
	readonly project_names: readonly ProjectNames[];
	readonly map_cache: SourceFileMapCache;
	readonly stage_timer: LintStageTimer;
	readonly ast_adapters: TypeScriptAstAdapterDependencies;
};

export type ASTVerifierTestSourceSnapshot = {
	readonly ast_file: TypeScriptAstFile;
	readonly map_cache: SourceFileMapCache;
	readonly source_file: ts.SourceFile;
	readonly source_record: LintSourceRecordData;
	readonly traversal: TypeScriptAstTraversal;
};
