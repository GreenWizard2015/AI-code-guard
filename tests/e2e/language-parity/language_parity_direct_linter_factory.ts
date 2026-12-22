import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { SourceText } from "src/io/source_text";
import { DEFAULT_CODING_RULE_LINTER_OPTIONS } from "src/linting/constants";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { EMPTY_PROJECT_NAMES } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { LanguageParityDirectRuleRuntimeFactory } from "tests/e2e/language-parity/language_parity_direct_rule_runtime_factory";
import type { DirectSource } from "tests/language-parity/protocols";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

/** Responsibilities: _single-source rule scope_, _direct parity linter composition_, _direct linter creation_. **/
export class LanguageParityDirectLinterFactory {
	/** Responsibilities: _direct parity linter creation_. **/
	public create(source: DirectSource): CodingRuleLinter {
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_adapter_factory = new TypeScriptAstAdapters();
		const ast_adapters = ast_adapter_factory.dependencies();
		const rule_runtime_factory = new LanguageParityDirectRuleRuntimeFactory();
		const rule_scope = rule_runtime_factory.create(source, ast_adapters);
		return new CodingRuleLinter({
			rule_scope,
			project_root: process.cwd(),
			source_io: new SourceText(),
			project_names: EMPTY_PROJECT_NAMES,
			map_cache: new SourceFileMapCache(),
			ast_options_factory: ast_file_fixture,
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
	}
}
