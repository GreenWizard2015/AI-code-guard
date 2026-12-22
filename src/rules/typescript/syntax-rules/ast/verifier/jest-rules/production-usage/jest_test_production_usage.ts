import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { ViolationContract } from "src/reporting_protocols";
import { ProductionImportIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/production_import_index";
import type {
	JestProductionUsageAstAdapters,
	JestTestProductionUsageContract,
	JestTestProductionUsageOptions,
	ProductionImportIndexContract,
	ProductionImportIndexOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/types";
import { ProductionUsageScanner } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/production-usage/production_usage_scanner";
import type ts from "typescript";

/** Responsibilities: _Jest production usage diagnostics_, _production import indexing_. **/
export class JestTestProductionUsage implements JestTestProductionUsageContract {
	private readonly _options: JestTestProductionUsageOptions;
	private readonly _usage_rule: DiagnosticRule;
	private readonly _ast_adapters: JestProductionUsageAstAdapters;

	/** Responsibilities: _production usage analysis setup_. **/
	public constructor(
		options: JestTestProductionUsageOptions,
		ast_adapters: JestProductionUsageAstAdapters,
	) {
		this._options = options;
		this._usage_rule = new DiagnosticRule("test-production-usage");
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _production import collection_. **/
	public production_imports(): ProductionImportIndexContract {
		const { test_path_syntax, source_file, resolver } = this._options;
		const import_options: ProductionImportIndexOptions = { test_path_syntax, source_file, resolver };
		const imports = new ProductionImportIndex(import_options, this._ast_adapters);
		imports.collect();
		return imports;
	}

	/** Responsibilities: _production usage diagnostics_. **/
	public violations(
		imports: ProductionImportIndexContract,
		tests: readonly ts.CallExpression[],
	): ViolationContract[] {
		const { suite_collector, file, source_file } = this._options;
		const fixture_imports = imports.fixture_import_names();
		const violations: ViolationContract[] = [];
		for (const test of tests) {
			suite_collector.with_callback(test, (callback) => {
				if (callback.body === undefined) {
					return;
				}
				const scanner = new ProductionUsageScanner(
					source_file,
					imports,
					fixture_imports,
					{ callback },
					this._ast_adapters,
				);
				if (scanner.uses(callback.body)) {
					return;
				}
				const line = callback.body.getSourceFile().getLineAndCharacterOfPosition(test.getStart()).line + 1;
				violations.push(this._usage_rule.violation(file, line));
			});
		}
		return violations;
	}
}
