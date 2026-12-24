import { NodeCryptoAdapter } from "src/core/node_crypto_adapter";
import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { DuplicateTypeShapes } from "src/duplicate_type_shapes";
import { SourceText } from "src/io/source_text";
import { LintStageTimer } from "src/lint_stage_timer";
import { CodingRuleLinter } from "src/linting/file_linting/coding_rule_linter";
import { AstPropertyBindingIndex } from "src/model/ast/ast_property_binding_index";
import { TypeScriptAstNodeObserverRegistry } from "src/model/type_script_ast_node_observer_registry";
import { NodePathAdapter } from "src/node_path_adapter";
import { Syntax } from "src/parser/analysis/syntax";
import type { ViolationContract } from "src/reporting_protocols";
import type { SourceFileAstContract } from "src/source_protocols";
import { TypeScriptAstAdapters } from "src/type_script_ast_adapters";
import { DisabledPythonAstProcessLauncher } from "tests/bridge/ts/core/disabled_python_ast_process_launcher";
import { ParsedSourceFiles } from "tests/bridge/ts/core/parsed_source_files";
import { EMPTY_PROJECT_NAMES, PROJECT_ROOT } from "tests/core/constants";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";
import { ASTVerifierTestContext } from "tests/rules/typescript/syntax-rules/ast/ast_verifier_test_context";

describe("AST-detectable object source aliases", () => {
	test.each([
		{
			name: "detects destructured Object.assign aliases",
			file_name: "callable-object-assign-alias.ts",
			source_lines: [
				"const object_alias = Object;",
				"const second_alias = object_alias;",
				"const { assign: object_assign } = second_alias;",
				'const alias_assign_source = object_assign({ alias_assign_key: "alias_assign_run" }, {});',
				"const { alias_assign_key } = alias_assign_source;",
				"class AliasAssignObjectCallables { [alias_assign_key](): void {} }",
				"const { alias_assign_run } = new AliasAssignObjectCallables();",
				"const alias_assign_object_service = { alias_assign_run };",
			],
		},
		{
			name: "detects transitive destructured Object.assign aliases",
			file_name: "callable-object-assign-transitive.ts",
			source_lines: [
				"const { assign } = Object;",
				"const object_assign = assign;",
				'const source = object_assign({ transitive_key: "transitive_run" }, {});',
				"const { transitive_key } = source;",
				"class TransitiveAssignObjectCallables { [transitive_key](): void {} }",
				"const { transitive_run } = new TransitiveAssignObjectCallables();",
				"const transitive_service = { transitive_run };",
			],
		},
		{
			name: "detects computed Object.assign calls",
			file_name: "callable-object-assign-computed.ts",
			source_lines: [
				'const source = Object["assign"]({ computed_key: "computed_run" }, {});',
				"const { computed_key } = source;",
				"class ComputedAssignObjectCallables { [computed_key](): void {} }",
				"const { computed_run } = new ComputedAssignObjectCallables();",
				"const computed_service = { computed_run };",
			],
		},
		{
			name: "detects computed Object.assign key aliases",
			file_name: "callable-object-assign-key-alias.ts",
			source_lines: [
				'const assign_key = "assign";',
				'const source = Object[assign_key]({ alias_key: "alias_run" }, {});',
				"const { alias_key } = source;",
				"class AliasAssignObjectCallables { [alias_key](): void {} }",
				"const { alias_run } = new AliasAssignObjectCallables();",
				"const alias_service = { alias_run };",
			],
		},
		{
			name: "detects nested array computed Object.assign key aliases",
			file_name: "callable-object-assign-nested-array.ts",
			source_lines: [
				'const [[assign_key]] = [["assign"]];',
				'const source = Object[assign_key]({ nested_key: "nested_run" }, {});',
				"const { nested_key } = source;",
				"class NestedAssignObjectCallables { [nested_key](): void {} }",
				"const { nested_run } = new NestedAssignObjectCallables();",
				"const nested_service = { nested_run };",
			],
		},
		{
			name: "detects array-rest computed Object.assign key aliases",
			file_name: "callable-object-assign-array-rest.ts",
			source_lines: [
				'const [...assign_keys] = ["assign"];',
				"const [assign_key] = assign_keys;",
				'const source = Object[assign_key]({ rest_key: "rest_run" }, {});',
				"const { rest_key } = source;",
				"class RestAssignObjectCallables { [rest_key](): void {} }",
				"const { rest_run } = new RestAssignObjectCallables();",
				"const rest_service = { rest_run };",
			],
		},
		{
			name: "detects array-spread computed Object.assign key aliases",
			file_name: "callable-object-assign-array-spread.ts",
			source_lines: [
				'const spread_keys = [...["assign"]];',
				"const [assign_key] = spread_keys;",
				'const source = Object[assign_key]({ spread_key: "spread_run" }, {});',
				"const { spread_key } = source;",
				"class SpreadAssignObjectCallables { [spread_key](): void {} }",
				"const { spread_run } = new SpreadAssignObjectCallables();",
				"const spread_service = { spread_run };",
			],
		},
		{
			name: "detects conditional array computed Object.assign key aliases",
			file_name: "callable-object-assign-conditional-array.ts",
			source_lines: [
				"declare const use_first: boolean;",
				'const assign_keys = use_first ? ["assign"] : ["assign"];',
				"const [assign_key] = assign_keys;",
				'const source = Object[assign_key]({ conditional_key: "conditional_run" }, {});',
				"const { conditional_key } = source;",
				"class ConditionalAssignObjectCallables { [conditional_key](): void {} }",
				"const { conditional_run } = new ConditionalAssignObjectCallables();",
				"const conditional_service = { conditional_run };",
			],
		},
		{
			name: "detects assigned array computed Object.assign key aliases",
			file_name: "callable-object-assign-array-assignment.ts",
			source_lines: [
				"let assign_keys: string[] = [];",
				'assign_keys = ["assign"];',
				"const [assign_key] = assign_keys;",
				'const source = Object[assign_key]({ assigned_key: "assigned_run" }, {});',
				"const { assigned_key } = source;",
				"class AssignedAssignObjectCallables { [assigned_key](): void {} }",
				"const { assigned_run } = new AssignedAssignObjectCallables();",
				"const assigned_service = { assigned_run };",
			],
		},
		{
			name: "detects concatenated array computed Object.assign key aliases",
			file_name: "callable-object-assign-array-concat.ts",
			source_lines: [
				'const keys = ["ass" + "ign"];',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ concat_key: "concat_run" }, {});',
				"const { concat_key } = source;",
				"class ConcatAssignObjectCallables { [concat_key](): void {} }",
				"const { concat_run } = new ConcatAssignObjectCallables();",
				"const concat_service = { concat_run };",
			],
		},
		{
			name: "detects aliased concatenated array computed Object.assign key aliases",
			file_name: "callable-object-assign-array-alias-concat.ts",
			source_lines: [
				'const suffix = "ign";',
				'const keys = ["ass" + suffix];',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ alias_concat_key: "alias_concat_run" }, {});',
				"const { alias_concat_key } = source;",
				"class AliasConcatAssignObjectCallables { [alias_concat_key](): void {} }",
				"const { alias_concat_run } = new AliasConcatAssignObjectCallables();",
				"const alias_concat_service = { alias_concat_run };",
			],
		},
		{
			name: "detects template array computed Object.assign key aliases",
			file_name: "callable-object-assign-array-template.ts",
			source_lines: [
				'const suffix = "ign";',
				"const keys = [`ass${suffix}`];",
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ template_key: "template_run" }, {});',
				"const { template_key } = source;",
				"class TemplateAssignObjectCallables { [template_key](): void {} }",
				"const { template_run } = new TemplateAssignObjectCallables();",
				"const template_service = { template_run };",
			],
		},
		{
			name: "detects spread Object.assign object sources",
			file_name: "callable-object-assign-object-spread.ts",
			source_lines: [
				'const source = Object.assign(...[{ spread_object_key: "spread_object_run" }]);',
				"const { spread_object_key } = source;",
				"class SpreadObjectAssignCallables { [spread_object_key](): void {} }",
				"const { spread_object_run } = new SpreadObjectAssignCallables();",
				"const spread_object_service = { spread_object_run };",
			],
		},
		{
			name: "detects aliased spread Object.assign object sources",
			file_name: "callable-object-assign-object-spread-alias.ts",
			source_lines: [
				'const sources = [{ aliased_spread_key: "aliased_spread_run" }];',
				"const source = Object.assign(...sources);",
				"const { aliased_spread_key } = source;",
				"class AliasedSpreadObjectAssignCallables { [aliased_spread_key](): void {} }",
				"const { aliased_spread_run } = new AliasedSpreadObjectAssignCallables();",
				"const aliased_spread_service = { aliased_spread_run };",
			],
		},
		{
			name: "detects indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread.ts",
			source_lines: [
				'const sources = [[{ indexed_spread_key: "indexed_spread_run" }]][0];',
				"const source = Object.assign(...sources);",
				"const { indexed_spread_key } = source;",
				"class IndexedSpreadObjectAssignCallables { [indexed_spread_key](): void {} }",
				"const { indexed_spread_run } = new IndexedSpreadObjectAssignCallables();",
				"const indexed_spread_service = { indexed_spread_run };",
			],
		},
	])("$name", ({ file_name, source_lines }) => {
		const source_files = new ParsedSourceFiles(
			{
				process_launcher: new DisabledPythonAstProcessLauncher(),
				reporting_root: PROJECT_ROOT,
				node_runtime_adapter: new NodeRuntimeAdapter(),
				path_adapter: new NodePathAdapter(),
				crypto_adapter: new NodeCryptoAdapter(),
				unique_token_adapter: new NodeCryptoAdapter(),
			},
			new SourceFileMapCache(),
			new LintStageTimer(),
		);
		/** Responsibilities: _object source alias cases_. **/
		const lint_file_scope = (
			source_ast: SourceFileAstContract,
			stage_timer: LintStageTimer,
			filesystem_fallback: boolean,
		): ViolationContract[] => {
			const source_snapshot = source_ast.snapshot();
			const adapter_factory = new TypeScriptAstAdapters();
			const context_ast_adapters = adapter_factory.dependencies();
			const context = new ASTVerifierTestContext({
				source_file: source_snapshot.source_file,
				project_names: [],
				map_cache: new SourceFileMapCache(),
				stage_timer: new LintStageTimer(),
				ast_adapters: context_ast_adapters,
			});
			const state = context.state();
			const rule_scope = state.project.rule_scope;
			const ast_adapter_factory = new TypeScriptAstAdapters();
			const ast_adapters = ast_adapter_factory.dependencies();
			const linter = new CodingRuleLinter({
				rule_scope,
				project_root: ".",
				source_io: new SourceText(),
				project_names: EMPTY_PROJECT_NAMES,
				map_cache: new SourceFileMapCache(),
				ast_options_factory: new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly()),
				syntax: new Syntax(ast_adapters.module_analysis.type_nodes),
				duplicate_type_shapes: new DuplicateTypeShapes(ast_adapters.typescript),
				property_bindings: new AstPropertyBindingIndex(ast_adapters),
				options: {
					filesystem_fallback,
					apply_source_filters: true,
					registry_constructor: TypeScriptAstNodeObserverRegistry,
					typescript_ast_adapters: ast_adapters,
					path_adapter: new NodePathAdapter(),
				},
			});
			return linter.lint_typescript(source_ast, stage_timer);
		};
		const violations = lint_file_scope(
			source_files.parse_typescript(file_name, source_lines.join("\n")),
			new LintStageTimer(),
			true,
		);
		expect(violations.filter((violation) => violation.rule_id() === "typescript-fake-object")).toHaveLength(1);
	});
});
