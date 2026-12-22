import type { JestSuite } from "src/types";
import { JEST_SHAPES } from "src/constants";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { ViolationContract } from "src/reporting_protocols";
import type { JestSuiteCollectorContract } from "src/testing_protocols";
import type { JestInlineAssertionObjectLiteralsContract } from "src/testing_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";
import type { JestAssertionAstAdapterDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/types";
import { JestInlineAssertionAliasAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/jest_inline_assertion_alias_analysis";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstStatementAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _assertion operand analysis_, _object literal ownership_. **/
export class JestInlineAssertionObjectLiterals implements JestInlineAssertionObjectLiteralsContract {
	private readonly _file: string;
	private readonly _source_file: ts.SourceFile;
	private readonly _suite_collector: JestSuiteCollectorContract;
	private readonly _expect_aliases: TypeScriptExpressionAliasesContract;
	private readonly _rule: DiagnosticRuleContract;
	private readonly _alias_analysis: JestInlineAssertionAliasAnalysis;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _statements: TypeScriptAstStatementAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _Jest equality operands_. **/
	private equality_operands(call: ts.CallExpression): ReadonlyMap<string, ts.Identifier> {
		const operands = new Map<string, ts.Identifier>();
		if (!this._expressions.shape.is_property_access(call.expression)) {
			return operands;
		}
		const matcher = call.expression.name.text;
		if (!JEST_SHAPES.has(matcher)) {
			return operands;
		}
		const expectation = call.expression.expression;
		if (!this._expressions.shape.is_call_expression(expectation)) {
			return operands;
		}
		this.append_equality_arguments(call, expectation, operands);
		return operands;
	}

	/** Responsibilities: _Jest equality assertion operands_. **/
	private append_equality_arguments(
		call: ts.CallExpression,
		expectation: ts.CallExpression,
		operands: Map<string, ts.Identifier>,
	): void {
		const expect_name = expectation.expression;
		if (!this._expressions.shape.is_identifier(expect_name)) {
			return;
		}
		if (!this._expect_aliases.receiver({ expression: expect_name, node: call })) {
			return;
		}
		this.append_equality_identifiers(operands, expectation.arguments, call.arguments);
	}

	/** Responsibilities: _Jest equality identifier pairs_. **/
	private append_equality_identifiers(
		operands: Map<string, ts.Identifier>,
		actual_arguments: ts.NodeArray<ts.Expression>,
		expected_arguments: ts.NodeArray<ts.Expression>,
	): void {
		const actual = actual_arguments[0];
		const expected = expected_arguments[0];
		if (actual === undefined || expected === undefined) {
			return;
		}
		if (!this._expressions.shape.is_identifier(actual)) {
			return;
		}
		if (!this._expressions.shape.is_identifier(expected)) {
			return;
		}
		operands.set(actual.text, actual);
		operands.set(expected.text, expected);
	}

	/** Responsibilities: _temporary operands before assertion_. **/
	private has_temporary_operand(
		operands: ReadonlyMap<string, ts.Identifier>,
		assertion_start: number,
		alias_declarations: ReadonlyMap<string, ts.VariableDeclaration>,
		reference_counts: ReadonlyMap<string, number>,
	): boolean {
		for (const name of operands.keys()) {
			const declaration = alias_declarations.get(name);
			if (declaration === undefined) {
				continue;
			}
			const declared_before = declaration.getStart(this._source_file) < assertion_start;
			const used_only_here = reference_counts.get(name) === 1;
			if (declared_before && used_only_here) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _first invalid equality line_. **/
	private invalid_assertion_line(
		assertion_scope: ts.Block,
		alias_declarations: ReadonlyMap<string, ts.VariableDeclaration>,
		reference_counts: ReadonlyMap<string, number>,
	): number {
		let line = 0;
		const visit = (node: ts.Node): void => {
			if (line > 0) {
				return;
			}
			if (this._expressions.shape.is_call_expression(node)) {
				const operands = this.equality_operands(node);
				const assertion_start = node.getStart(this._source_file);
				if (this.has_temporary_operand(operands, assertion_start, alias_declarations, reference_counts)) {
					line = this._source_file.getLineAndCharacterOfPosition(assertion_start).line + 1;
					return;
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(assertion_scope);
		return line;
	}

	/** Responsibilities: _diagnostic initialization_. **/
	public constructor(
		file: string,
		source_file: ts.SourceFile,
		suite_collector: JestSuiteCollectorContract,
		expect_aliases: TypeScriptExpressionAliasesContract,
		ast_adapters: JestAssertionAstAdapterDependencies,
	) {
		this._file = file;
		this._source_file = source_file;
		this._suite_collector = suite_collector;
		this._expect_aliases = expect_aliases;
		this._rule = new DiagnosticRule("inline-assertion-object-literals");
		this._alias_analysis = new JestInlineAssertionAliasAnalysis(ast_adapters);
		this._expressions = ast_adapters.expressions;
		this._statements = ast_adapters.statements;
		this._traversal = ast_adapters.traversal;
	}

	/** Responsibilities: _suite assertion diagnostics_. **/
	public append_suite(suite: JestSuite): ViolationContract[] {
		const violations: ViolationContract[] = [];
		for (const test of suite.tests) {
			violations.push(...this.append(test));
		}
		return violations;
	}

	/** Responsibilities: _single test assertion diagnostics_. **/
	public append(test: ts.CallExpression): ViolationContract[] {
		const violations: ViolationContract[] = [];
		this._suite_collector.with_callback(test, (callback) => {
			if (callback.body === undefined || !this._statements.loops.is_block(callback.body)) {
				return;
			}
			const alias_declarations = this._alias_analysis.object_literal_aliases(callback.body);
			if (alias_declarations.size === 0) {
				return;
			}
			const reference_counts = this._alias_analysis.reference_counts(callback.body, alias_declarations);
			const line = this.invalid_assertion_line(callback.body, alias_declarations, reference_counts);
			if (line > 0) {
				violations.push(this._rule.violation(this._file, line));
			}
		});
		return violations;
	}
}
