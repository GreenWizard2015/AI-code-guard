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

describe("AST-detectable array constructor sources", () => {
	test.each([
		{
			name: "detects Array.of computed Object.assign key aliases",
			file_name: "callable-object-assign-array-of.ts",
			source_lines: [
				"const array_alias = Array;",
				"const { of: array_of } = array_alias;",
				'const keys = array_of("assign");',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ array_of_key: "array_of_run" }, {});',
				"const { array_of_key } = source;",
				"class ArrayOfAssignObjectCallables { [array_of_key](): void {} }",
				"const { array_of_run } = new ArrayOfAssignObjectCallables();",
				"const array_of_service = { array_of_run };",
			],
		},
		{
			name: "detects Array.from computed Object.assign key aliases",
			file_name: "callable-object-assign-array-from.ts",
			source_lines: [
				'const keys = Array.from(["assign"]);',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ array_from_key: "array_from_run" }, {});',
				"const { array_from_key } = source;",
				"class ArrayFromAssignObjectCallables { [array_from_key](): void {} }",
				"const { array_from_run } = new ArrayFromAssignObjectCallables();",
				"const array_from_service = { array_from_run };",
			],
		},
		{
			name: "detects aliased Array.from computed Object.assign key aliases",
			file_name: "callable-object-assign-array-from-alias.ts",
			source_lines: [
				"const array_alias = Array;",
				"const { from: array_from } = array_alias;",
				'const source_keys = ["assign"];',
				"const keys = array_from(source_keys);",
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ array_from_alias_key: "array_from_alias_run" }, {});',
				"const { array_from_alias_key } = source;",
				"class ArrayFromAliasAssignObjectCallables { [array_from_alias_key](): void {} }",
				"const { array_from_alias_run } = new ArrayFromAliasAssignObjectCallables();",
				"const array_from_alias_service = { array_from_alias_run };",
			],
		},
		{
			name: "detects Array constructor computed Object.assign key aliases",
			file_name: "callable-object-assign-array-constructor.ts",
			source_lines: [
				"const array_alias = Array;",
				'const keys = array_alias("assign");',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ array_constructor_key: "array_constructor_run" }, {});',
				"const { array_constructor_key } = source;",
				"class ArrayConstructorAssignObjectCallables { [array_constructor_key](): void {} }",
				"const { array_constructor_run } = new ArrayConstructorAssignObjectCallables();",
				"const array_constructor_service = { array_constructor_run };",
			],
		},
		{
			name: "detects new Array computed Object.assign key aliases",
			file_name: "callable-object-assign-new-array.ts",
			source_lines: [
				'const keys = new Array("assign");',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ new_array_key: "new_array_run" }, {});',
				"const { new_array_key } = source;",
				"class NewArrayAssignObjectCallables { [new_array_key](): void {} }",
				"const { new_array_run } = new NewArrayAssignObjectCallables();",
				"const new_array_service = { new_array_run };",
			],
		},
		{
			name: "detects spread new Array computed Object.assign key aliases",
			file_name: "callable-object-assign-new-array-spread.ts",
			source_lines: [
				'const keys = new Array(...["assign"]);',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ new_array_spread_key: "new_array_spread_run" }, {});',
				"const { new_array_spread_key } = source;",
				"class NewArraySpreadAssignObjectCallables { [new_array_spread_key](): void {} }",
				"const { new_array_spread_run } = new NewArraySpreadAssignObjectCallables();",
				"const new_array_spread_service = { new_array_spread_run };",
			],
		},
		{
			name: "detects spread Array.from computed Object.assign key aliases",
			file_name: "callable-object-assign-array-from-spread.ts",
			source_lines: [
				'const keys = Array.from(...[["assign"]]);',
				"const [assign_key] = keys;",
				'const source = Object[assign_key]({ array_from_spread_key: "array_from_spread_run" }, {});',
				"const { array_from_spread_key } = source;",
				"class ArrayFromSpreadAssignObjectCallables { [array_from_spread_key](): void {} }",
				"const { array_from_spread_run } = new ArrayFromSpreadAssignObjectCallables();",
				"const array_from_spread_service = { array_from_spread_run };",
			],
		},
		{
			name: "detects aliased indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-alias.ts",
			source_lines: [
				"const index = 0;",
				'const sources = [[{ indexed_alias_key: "indexed_alias_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_alias_key } = source;",
				"class IndexedAliasSpreadObjectAssignCallables { [indexed_alias_key](): void {} }",
				"const { indexed_alias_run } = new IndexedAliasSpreadObjectAssignCallables();",
				"const indexed_alias_service = { indexed_alias_run };",
			],
		},
		{
			name: "detects transitive indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-transitive.ts",
			source_lines: [
				"const base_index = 0;",
				"const index = base_index;",
				'const sources = [[{ indexed_transitive_key: "indexed_transitive_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_transitive_key } = source;",
				"class IndexedTransitiveSpreadObjectAssignCallables { [indexed_transitive_key](): void {} }",
				"const { indexed_transitive_run } = new IndexedTransitiveSpreadObjectAssignCallables();",
				"const indexed_transitive_service = { indexed_transitive_run };",
			],
		},
		{
			name: "detects unary indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-unary.ts",
			source_lines: [
				"const index = +0;",
				'const sources = [[{ indexed_unary_key: "indexed_unary_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_unary_key } = source;",
				"class IndexedUnarySpreadObjectAssignCallables { [indexed_unary_key](): void {} }",
				"const { indexed_unary_run } = new IndexedUnarySpreadObjectAssignCallables();",
				"const indexed_unary_service = { indexed_unary_run };",
			],
		},
		{
			name: "detects arithmetic indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-arithmetic.ts",
			source_lines: [
				"const index = 1 - 1;",
				'const sources = [[{ indexed_arithmetic_key: "indexed_arithmetic_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_arithmetic_key } = source;",
				"class IndexedArithmeticSpreadObjectAssignCallables { [indexed_arithmetic_key](): void {} }",
				"const { indexed_arithmetic_run } = new IndexedArithmeticSpreadObjectAssignCallables();",
				"const indexed_arithmetic_service = { indexed_arithmetic_run };",
			],
		},
		{
			name: "detects bitwise indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-bitwise.ts",
			source_lines: [
				"const index = 0 | 0;",
				'const sources = [[{ indexed_bitwise_key: "indexed_bitwise_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_bitwise_key } = source;",
				"class IndexedBitwiseSpreadObjectAssignCallables { [indexed_bitwise_key](): void {} }",
				"const { indexed_bitwise_run } = new IndexedBitwiseSpreadObjectAssignCallables();",
				"const indexed_bitwise_service = { indexed_bitwise_run };",
			],
		},
		{
			name: "detects conditional indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-conditional.ts",
			source_lines: [
				"const index = true ? 0 : 0;",
				'const sources = [[{ indexed_conditional_key: "indexed_conditional_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_conditional_key } = source;",
				"class IndexedConditionalSpreadObjectAssignCallables { [indexed_conditional_key](): void {} }",
				"const { indexed_conditional_run } = new IndexedConditionalSpreadObjectAssignCallables();",
				"const indexed_conditional_service = { indexed_conditional_run };",
			],
		},
		{
			name: "detects logical indexed spread Object.assign object sources",
			file_name: "callable-object-assign-object-indexed-spread-logical.ts",
			source_lines: [
				"const index = 0 || 0;",
				'const sources = [[{ indexed_logical_key: "indexed_logical_run" }]][index];',
				"const source = Object.assign(...sources);",
				"const { indexed_logical_key } = source;",
				"class IndexedLogicalSpreadObjectAssignCallables { [indexed_logical_key](): void {} }",
				"const { indexed_logical_run } = new IndexedLogicalSpreadObjectAssignCallables();",
				"const indexed_logical_service = { indexed_logical_run };",
			],
		},
	])("$name", ({ file_name, source_lines }) => {
		const crypto_adapter = new NodeCryptoAdapter();
		const source_files = new ParsedSourceFiles(
			{
				process_launcher: new DisabledPythonAstProcessLauncher(),
				reporting_root: PROJECT_ROOT,
				node_runtime_adapter: new NodeRuntimeAdapter(),
				path_adapter: new NodePathAdapter(),
				crypto_adapter,
				unique_token_adapter: crypto_adapter,
			},
			new SourceFileMapCache(),
			new LintStageTimer(),
		);
		/** Responsibilities: _array constructor file linting_. **/
		const lint_file_scope = (
			source_ast: SourceFileAstContract,
			stage_timer: LintStageTimer,
			filesystem_fallback: boolean,
		): ViolationContract[] => {
			const ast_options_factory = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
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
			const ast_adapter_bundle = new TypeScriptAstAdapters();
			const ast_adapters = ast_adapter_bundle.dependencies();
			const linter = new CodingRuleLinter({
				rule_scope: rule_scope,
				project_root: ".",
				source_io: new SourceText(),
				project_names: EMPTY_PROJECT_NAMES,
				map_cache: new SourceFileMapCache(),
				ast_options_factory,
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
