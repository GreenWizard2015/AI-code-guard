import { describe, expect, test } from "@jest/globals";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { TypeScriptModuleExportsContext } from "src/focused/module-resolution/exports/type_script_module_exports_context";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { DEFAULT_CODING_RULE_LINTER_OPTIONS } from "src/linting/constants";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { TypeScriptSourceRuleRuntime } from "src/linting/type_script_source_rule_runtime";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { ProjectContextPreparedPythonScenario } from "tests/linting/file_linting/project_context_prepared_python_scenario";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("project context prepared Python AST", () => {
	test("uses the prepared Python AST without reparsing source text", () => {
		const ast_options_factory = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const scenario = new ProjectContextPreparedPythonScenario(new SourceFileMapCache());
		const prepared_ast = scenario.ast([{ line: 0, kind: "python-elif", name: "" }]);
		const { source_record, source_ast, source_io } = scenario.inputs(prepared_ast);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const module_exports_context = new TypeScriptModuleExportsContext({
			project_root: process.cwd(),
			source_files: source_record.source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: ast_adapters.typescript,
		});
		const module_exports = module_exports_context.module_exports();
		const runtime = new TypeScriptSourceRuleRuntime(
			source_record,
			EMPTY_PROJECT_NAMES,
			module_exports,
			[source_record],
			ast_adapters,
		);
		const linter = new CodingRuleLinter({
			rule_scope: runtime,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_python(source_ast, new LintStageTimer());

		expect(violations.map((violation) => [violation.line(), violation.rule_id()])).toEqual([[1, "python-elif"]]);
	});

	test("does not reparse invalid Python source when the prepared AST has no coding issues", () => {
		const ast_options_factory = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const scenario = new ProjectContextPreparedPythonScenario(new SourceFileMapCache());
		const prepared_ast = scenario.ast([]);
		const { source_record, source_ast, source_io } = scenario.inputs(prepared_ast);
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const module_exports_context = new TypeScriptModuleExportsContext({
			project_root: process.cwd(),
			source_files: source_record.source_resolver,
			filesystem_fallback: false,
			source_io,
			path_adapter: new NodePathAdapter(),
			typescript: ast_adapters.typescript,
		});
		const module_exports = module_exports_context.module_exports();
		const runtime = new TypeScriptSourceRuleRuntime(
			source_record,
			EMPTY_PROJECT_NAMES,
			module_exports,
			[source_record],
			ast_adapters,
		);
		const linter = new CodingRuleLinter({
			rule_scope: runtime,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory,
			syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
			duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
			property_bindings: new AstPropertyBindingIndex(ast_adapters),
			options: {
				...DEFAULT_CODING_RULE_LINTER_OPTIONS,
				registry_constructor: TypeScriptAstNodeObserverRegistry,
				typescript_ast_adapters: ast_adapters,
				path_adapter: new NodePathAdapter(),
			},
		});
		const violations = linter.lint_python(source_ast, new LintStageTimer());

		expect(violations).toEqual([]);
	});
});
