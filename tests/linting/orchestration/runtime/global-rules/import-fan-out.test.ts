import { describe, expect, test } from "@jest/globals";
import { AstModel } from "src/core/ast_model";
import { LintFileName } from "src/core/context/lint_file_name";
import { TypeScriptPrecomputedRuleResults } from "src/core/project-context/type_script_precomputed_rule_results";
import { SourceFileMapCache } from "src/core/project-source/source_file_map_cache";
import { ImportFanOut } from "src/linting/orchestration/runtime/global-rules/import_fan_out";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import { TypeScriptAstTraversal } from "src/parser/analysis/type_script_ast_traversal";
import type { ViolationContract } from "src/reporting_protocols";
import type { LintSourceRecordData } from "src/source_types";
import { TypeScriptPrecomputedRuleResultsMode } from "src/typescript_analysis_protocols";
import { ProjectContextAdapterAssembly } from "tests/core/project_context_adapter_assembly";
import { TypeScriptAstFileFixture } from "tests/model/type_script_ast_file_fixture";

describe("Python import fan-out", () => {
	test("reports more than twenty unique module paths", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const ast_model = new AstModel("python");
		const empty_ast = ast_model.empty_ast_file();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("fanout.py", "");
		const source_file = ast_file.source_file_node();
		const normalized_ast = {
			...empty_ast,
			source: {
				...empty_ast.source,
				python_imports: Array.from({ length: 21 }, (_, index) => ({
					line: index + 1,
					kind: "from" as const,
					module: `module_${index}`,
					names: [{ name: `value_${index}`, alias: "" }],
				})),
			},
		};
		const source: LintSourceRecordData = {
			absolute_path: "/project/fanout.py",
			relative_path: "fanout.py",
			file_name: new LintFileName("fanout.py"),
			text: "",
			normalized_ast,
			language: "python" as const,
			typescript_ast: ast_file_fixture.create("/project/fanout.py", ""),
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(source_file, ast_file_fixture.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const violations: ViolationContract[] = [];
		const rule = new ImportFanOut(20, new DiagnosticRule("import-fan-out"));

		rule.append(violations, source);

		expect(violations).toHaveLength(1);
	});

	test("allows twenty unique module paths", () => {
		const source_file_map_cache = new SourceFileMapCache();
		const ast_model = new AstModel("python");
		const empty_ast = ast_model.empty_ast_file();
		const ast_file_fixture = new TypeScriptAstFileFixture(new ProjectContextAdapterAssembly());
		const ast_file = ast_file_fixture.create("fanout.py", "");
		const source_file = ast_file.source_file_node();
		const normalized_ast = {
			...empty_ast,
			source: {
				...empty_ast.source,
				python_imports: Array.from({ length: 20 }, (_, index) => ({
					line: index + 1,
					kind: "from" as const,
					module: `module_${index}`,
					names: [{ name: `value_${index}`, alias: "" }],
				})),
			},
		};
		const source: LintSourceRecordData = {
			absolute_path: "/project/fanout.py",
			relative_path: "fanout.py",
			file_name: new LintFileName("fanout.py"),
			text: "",
			normalized_ast,
			language: "python" as const,
			typescript_ast: ast_file,
			source_resolver: source_file_map_cache.for_map(new Map()),
			traversal: new TypeScriptAstTraversal(source_file, ast_file_fixture.module_dependencies()),
			precomputed_rule_results: new TypeScriptPrecomputedRuleResults(
				TypeScriptPrecomputedRuleResultsMode.Replay,
				new Map(),
			),
		};
		const violations: ViolationContract[] = [];
		const rule = new ImportFanOut(20, new DiagnosticRule("import-fan-out"));

		rule.append(violations, source);

		expect(violations).toEqual([]);
	});
});
