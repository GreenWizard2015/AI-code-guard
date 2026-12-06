import { resolve } from "node:path";
import { PYTHON_LANGUAGE, TYPESCRIPT_LANGUAGE } from "src/constants";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { PythonAstBridge } from "src/core/python-ast/python_ast_bridge";
import { PythonAstData } from "src/core/python-ast/python_ast_data";
import { InMemoryProjectSourceIO } from "src/io/in_memory_project_source_io";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import { TypeScriptAstFile } from "src/model/ast/type_script_ast_file";
import { TypeScriptModuleExportsContext } from "src/module-resolution/exports/type_script_module_exports_context";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import type { CallableRulePair, DirectCase, DirectSource } from "tests/language-parity/protocols";

/** Responsibilities: _direct parity source preparation_, _direct parity cases execution_. **/
export class LanguageParityDirectCaseRunner {
	private readonly _python_ast_data: PythonAstData;
	private readonly _source_file_map_cache: SourceFileMapCache;

	/** Responsibilities: _single-source rule scope_. **/
	private file_scope(source_ast: SourceFileAst, typescript_ast: TypeScriptAstFile): TypeScriptSourceRuleRuntime {
		const source = source_ast.snapshot();
		let source_language = TYPESCRIPT_LANGUAGE;
		if (source_ast.python()) {
			source_language = PYTHON_LANGUAGE;
		}
		const record: LintSourceRecordData = {
			absolute_path: resolve(source.file),
			relative_path: source.file,
			file_name: new LintFileName(source.file),
			text: source.text,
			normalized_ast: source.normalized_ast,
			language: source_language,
			typescript_ast,
			source_resolver: source.source_resolver,
			traversal: source.traversal,
			precomputed_rule_results: source.precomputed_rule_results,
		};
		const module_exports_context = new TypeScriptModuleExportsContext(
			process.cwd(),
			record.source_resolver,
			false,
			new InMemoryProjectSourceIO(new Map()),
		);
		return new TypeScriptSourceRuleRuntime(record, EMPTY_PROJECT_NAMES, module_exports_context.module_exports(), [
			record,
		]);
	}

	/** Responsibilities: _direct parity source construction_. **/
	private direct_source(file: string, text: string, python: boolean): DirectSource {
		const ast_file = new TypeScriptAstFile(file, text);
		let normalized_ast = ast_file.normalized();
		if (python) {
			normalized_ast = this._python_ast_data.source_ast(text);
		}
		const source_ast = new SourceFileAst({
			file,
			text,
			normalized_ast,
			source_file: ast_file.source_file_node(),
			source_resolver: this._source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(ast_file.source_file_node()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Unavailable,
				new Map(),
			),
		});
		return { ast_file, source_ast };
	}

	/** Responsibilities: _direct parity linter construction_. **/
	private direct_linter(source: DirectSource): CodingRuleLinter {
		return new CodingRuleLinter(
			this.file_scope(source.source_ast, source.ast_file),
			process.cwd(),
			new SourceText(),
			EMPTY_PROJECT_NAMES,
		);
	}

	/** Responsibilities: _direct parity fixture initialization_. **/
	public constructor() {
		this._source_file_map_cache = new SourceFileMapCache();
		const python_ast_bridge = new PythonAstBridge();
		this._python_ast_data = new PythonAstData(python_ast_bridge.options());
	}

	/** Responsibilities: _direct language parity comparison_. **/
	public direct_results(cases: readonly DirectCase[], pair: CallableRulePair): boolean[][] {
		return cases.map((item) => {
			const typescript_source = this.direct_source(`${item.rule_id}.ts`, item.typescript, false);
			const python_source = this.direct_source(`${item.rule_id}.py`, item.python, true);
			const typescript_linter = this.direct_linter(typescript_source);
			const python_linter = this.direct_linter(python_source);
			return pair(
				typescript_linter.lint_typescript(typescript_source.source_ast, new LintStageTimer()),
				python_linter.lint_python(python_source.source_ast, new LintStageTimer()),
				item.rule_id,
			);
		});
	}
}
