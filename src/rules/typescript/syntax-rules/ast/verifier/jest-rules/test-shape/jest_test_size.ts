import { MAX_CLASS_LINES } from "src/constants";
import type { TypeScriptStatementSlocContract } from "src/model/protocols";
import type { JestTestSizeAstAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/test-shape/types";
import type { JestSuiteCollectorContract, JestTestSizeContract } from "src/testing_protocols";
import type { JestTestCaseCounterContract } from "src/testing_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import type { JestSuite } from "src/types";
import type ts from "typescript";

/** Responsibilities: _test size_, _suite size_. **/
export class JestTestSize implements JestTestSizeContract {
	private readonly _statement_sloc: TypeScriptStatementSlocContract;
	private readonly _suite_collector: JestSuiteCollectorContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _test_case_counter: JestTestCaseCounterContract;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _Jest test-size dependencies_. **/
	public constructor(
		source_file: ts.SourceFile,
		suite_collector: JestSuiteCollectorContract,
		test_case_counter: JestTestCaseCounterContract,
		statement_sloc: TypeScriptStatementSlocContract,
		ast_adapters: JestTestSizeAstAdapters,
	) {
		this._statement_sloc = statement_sloc;
		this._suite_collector = suite_collector;
		this._source_file = source_file;
		this._test_case_counter = test_case_counter;
		this._loop_statements = ast_adapters.statements.loops;
	}
	/** Responsibilities: _public operation_. **/
	public body(bodies: ts.Block[]): number {
		for (const body of bodies) {
			const sloc = this._statement_sloc.compound_sloc(body);
			return sloc + (body.statements.length > 0 ? 2 : 0);
		}
		return this._source_file.statements.length;
	}

	/** Responsibilities: _individual Jest callback SLOC_. **/
	public test_body(body: ts.ConciseBody): number {
		if (!this._loop_statements.is_block(body)) {
			return 2;
		}
		return 1 + this._statement_sloc.compound_sloc(body);
	}

	/** Responsibilities: _Jest suite size aggregation_. **/
	public suite(suite: JestSuite): number {
		let callbacks = 0;
		for (const test of suite.tests) {
			this._suite_collector.with_callback(test, (callback) => {
				if (callback.body !== undefined && this._loop_statements.is_block(callback.body)) {
					callbacks += this.body([callback.body]);
				}
			});
		}
		let setup = 0;
		const suite_body = suite.body.at(0);
		if (suite_body !== undefined) {
			const direct_size = this._statement_sloc.compound_sloc(suite_body);
			if (direct_size > MAX_CLASS_LINES) {
				setup = direct_size;
			}
		}
		const test_count_weight = this._test_case_counter.test_count(suite.tests) * 4;
		return callbacks + setup + test_count_weight;
	}
}
