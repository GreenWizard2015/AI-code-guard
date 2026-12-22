import { resolve } from "node:path";
import { PYTHON_LANGUAGE, TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import { NodePathAdapter } from "src/node_path_adapter";
import type { LintSourceRecordData } from "src/source_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import type { DirectSource } from "tests/language-parity/protocols";

/** Responsibilities: _language parity_, _direct rule runtime_. **/
export class LanguageParityDirectRuleRuntimeFactory {
	/** Responsibilities: _single-source rule scope_. **/
	public create(source: DirectSource, ast_adapters: TypeScriptAstAdapterDependencies): TypeScriptSourceRuleRuntime {
		const snapshot = source.source_ast.snapshot();
		let language = TYPESCRIPT_LANGUAGE;
		if (source.source_ast.python()) {
			language = PYTHON_LANGUAGE;
		}
		const record: LintSourceRecordData = {
			absolute_path: resolve(snapshot.file),
			relative_path: snapshot.file,
			file_name: new LintFileName(snapshot.file),
			text: snapshot.text,
			normalized_ast: snapshot.normalized_ast,
			language,
			typescript_ast: source.ast_file,
			source_resolver: snapshot.source_resolver,
			traversal: snapshot.traversal,
			precomputed_rule_results: snapshot.precomputed_rule_results,
		};
		const path_adapter = new NodePathAdapter();
		const module_exports_context = new TypeScriptModuleExportsContext({
			project_root: process.cwd(),
			source_files: record.source_resolver,
			filesystem_fallback: false,
			source_io: new InMemoryProjectSourceIO(new Map(), path_adapter),
			path_adapter,
			typescript: ast_adapters.typescript,
		});
		return new TypeScriptSourceRuleRuntime(
			record,
			EMPTY_PROJECT_NAMES,
			module_exports_context.module_exports(),
			[record],
			ast_adapters,
		);
	}
}
