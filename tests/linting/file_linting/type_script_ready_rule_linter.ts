import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { DEFAULT_CODING_RULE_LINTER_OPTIONS } from "src/linting/constants";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { SourceFileAst } from "src/linting/orchestration/runtime/file_linting/source_file_ast";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import type { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

/** Responsibilities: _ready-rule linter assembly_, _ready-rule source diagnostics_. **/
export class TypeScriptReadyRuleLinter {
	private readonly _ast_options_factory: TypeScriptAstFileFixture;

	/** Responsibilities: _ready-rule linter dependencies_. **/
	public constructor(ast_options_factory: TypeScriptAstFileFixture) {
		this._ast_options_factory = ast_options_factory;
	}

	/** Responsibilities: _ready-rule source diagnostics_. **/
	public lint(source: LintSourceRecordData): ViolationContract[] {
		const source_file = source.typescript_ast.source_file_node();
		const source_ast = new SourceFileAst({
			file: source.relative_path,
			text: source.text,
			normalized_ast: source.normalized_ast,
			source_file,
			source_resolver: source.source_resolver,
			traversal: source.traversal,
			precomputed_rule_results: source.precomputed_rule_results,
		});
		const adapter_factory = new TypeScriptAstAdapters();
		const context_ast_adapters = adapter_factory.dependencies();
		const context = new ASTVerifierTestContext({
			source_file,
			project_names: [],
			map_cache: new SourceFileMapCache(),
			stage_timer: new LintStageTimer(),
			ast_adapters: context_ast_adapters,
		});
		const ast_adapter_bundle = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_bundle.dependencies();
		const linter = new CodingRuleLinter({
			rule_scope: context.state().project.rule_scope,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: this._ast_options_factory,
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
		return linter.lint_typescript(source_ast, new LintStageTimer());
	}
}
