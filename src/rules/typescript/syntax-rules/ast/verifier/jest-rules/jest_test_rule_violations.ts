import { DiagnosticRule } from "src/model/diagnostic_rule";
import { TypeScriptStatementSloc } from "src/analysis/metrics/type_script_statement_sloc";
import { TypeScriptExpressionIdentity } from "src/model/typescript/type_script_expression_identity";
import type { ViolationContract } from "src/reporting_protocols";
import { JestInlineAssertionObjectLiterals } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/jest_inline_assertion_object_literals";
import { JestTestTypeChecks } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/assertions/jest_test_type_checks";
import { JestExecutionDependencyRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_execution_dependency_rules";
import { JestHiddenOperationAliases } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_hidden_operation_aliases";
import type {
	JestDiagnosticRuleContract,
	JestExecutionDependencyRulesContract,
	JestTestRuleViolationsContract,
	JestTestSuitePolicyContract,
	JestTestTypeChecksContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_protocols";
import type { JestSuite } from "src/types";
import type {
	JestExecutionDependencyRequest,
	JestSuiteAliases,
	JestSuitePolicyRequest,
	JestTestRuleComposerOptions,
	JestTestTypeRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition_types";
import type {
	JestTestSuitePolicyAnalysis,
	JestTestSuitePolicyCollaborators,
} from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/types";
import { JestTestSuitePolicy } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_suite_policy";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _Jest hidden operation analysis_, _Jest suite policy validation_, _Jest dependency diagnostics_, _Jest test type analysis_. **/
export class JestTestRuleViolations implements JestTestRuleViolationsContract {
	private readonly _options: JestTestRuleComposerOptions;
	private readonly _aliases: JestSuiteAliases;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _declaration_callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _Jest hidden operation violations_. **/
	private hidden_operation_violations(): ViolationContract[] {
		const aliases = new JestHiddenOperationAliases(this._options.source_file, this._ast_adapters);
		const callback_index = aliases.initialize();
		const rule = new DiagnosticRule("test-hidden-operations");
		const violations: ViolationContract[] = [];
		const visit = (node: ts.Node): void => {
			if (!callback_index.contains(node)) {
				this.hidden_declaration(node, rule, violations);
			}
			if (this._expression_shape.is_call_expression(node)) {
				if (aliases.recognizes_hidden_operation(node.expression)) {
					const line =
						this._options.source_file.getLineAndCharacterOfPosition(node.getStart(this._options.source_file)).line + 1;
					violations.push(rule.violation(this._options.file, line));
				}
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(this._options.source_file);
		return violations;
	}

	/** Responsibilities: _Jest shared declaration violations_. **/
	private hidden_declaration(node: ts.Node, rule: JestDiagnosticRuleContract, violations: ViolationContract[]): void {
		if (!this.shared_declaration(node)) {
			return;
		}
		const line =
			this._options.source_file.getLineAndCharacterOfPosition(node.getStart(this._options.source_file)).line + 1;
		violations.push(rule.violation(this._options.file, line));
	}

	/** Responsibilities: _Jest shared declaration classification_. **/
	private shared_declaration(node: ts.Node): boolean {
		const statement_declaration =
			this._declaration_members.is_variable_statement(node) ||
			this._declaration_callables.is_function_declaration(node);
		const class_declaration =
			this._declaration_callables.is_class_declaration(node) ||
			this._declaration_callables.is_method_declaration(node);
		return statement_declaration || class_declaration;
	}

	/** Responsibilities: _Jest suite policy violations_. **/
	private suite_policy_violations(request: JestSuitePolicyRequest): ViolationContract[] {
		const policy = this.suite_policy(request.suites, request.aliases);
		const violations: ViolationContract[] = [];
		policy.append_violations(request.suites, violations);
		return violations;
	}

	/** Responsibilities: _Jest suite policy collaborators_. **/
	private suite_policy_collaborators(collaborator_aliases: JestSuiteAliases): JestTestSuitePolicyCollaborators {
		return {
			suite_collector: collaborator_aliases.suite_collector,
			inline_objects: new JestInlineAssertionObjectLiterals(
				this._options.file,
				this._options.source_file,
				collaborator_aliases.suite_collector,
				collaborator_aliases.expect_aliases,
				{
					expressions: this._ast_adapters.expressions,
					declarations: this._ast_adapters.declarations,
					statements: this._ast_adapters.statements,
					traversal: this._ast_adapters.compiler.traversal,
				},
			),
			bindings: this._options.bindings,
		};
	}

	/** Responsibilities: _Jest suite policy analysis_. **/
	private suite_policy_analysis(analysis_aliases: JestSuiteAliases): JestTestSuitePolicyAnalysis {
		return {
			expect_aliases: analysis_aliases.expect_aliases,
			stage_timer: this._options.stage_timer,
			statement_sloc: new TypeScriptStatementSloc(this._ast_adapters.statements),
			expression_identity: new TypeScriptExpressionIdentity(this._ast_adapters.source_inspection.source_text_scanner),
			ast_adapters: {
				compiler_semantics: this._ast_adapters.compiler.compiler_semantics,
				declarations: this._ast_adapters.declarations,
				expressions: this._ast_adapters.expressions,
				statements: this._ast_adapters.statements,
				traversal: this._ast_adapters.compiler.traversal,
			},
		};
	}

	/** Responsibilities: _Jest suite policy assembly_. **/
	private suite_policy(suites: JestSuite[], policy_aliases: JestSuiteAliases): JestTestSuitePolicyContract {
		return new JestTestSuitePolicy({
			context: {
				file: this._options.file,
				source_file: this._options.source_file,
				suites,
			},
			collaborators: this.suite_policy_collaborators(policy_aliases),
			analysis: this.suite_policy_analysis(policy_aliases),
		});
	}

	/** Responsibilities: _Jest execution dependency violations_. **/
	private execution_dependency_violations(request: JestExecutionDependencyRequest): ViolationContract[] {
		const rules: JestExecutionDependencyRulesContract = new JestExecutionDependencyRules({
			file: this._options.file,
			source_file: this._options.source_file,
			suite_collector: request.suite_collector,
			suite_tests: request.ordered_suites.flatMap((suite) => suite.tests),
			bindings: this._options.bindings,
			ast: this._ast_adapters,
		});
		return [...rules.time_dependency_violations(), ...rules.order_dependency_violations()];
	}

	/** Responsibilities: _Jest test type violations_. **/
	private test_type_violations(request: JestTestTypeRequest): ViolationContract[] {
		const checks: JestTestTypeChecksContract = new JestTestTypeChecks(
			this._options.file,
			this._options.source_file,
			request.aliases.suite_collector,
			request.aliases.expect_aliases,
			{
				expressions: this._ast_adapters.expressions,
				traversal: this._ast_adapters.compiler.traversal,
			},
		);
		const violations: ViolationContract[] = [];
		for (const suite of request.test_suites) {
			for (const test of suite.tests) {
				violations.push(...checks.append(test));
			}
		}
		return violations;
	}

	/** Responsibilities: _Jest rule violation initialization_. **/
	public constructor(
		options: JestTestRuleComposerOptions,
		aliases: JestSuiteAliases,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._options = options;
		this._aliases = aliases;
		this._ast_adapters = ast_adapters;
		this._traversal = ast_adapters.compiler.traversal;
		this._expression_shape = ast_adapters.expressions.shape;
		this._declaration_members = ast_adapters.declarations.members;
		this._declaration_callables = ast_adapters.declarations.callables;
	}

	/** Responsibilities: _Jest test rule violations_. **/
	public rule_violations(): ViolationContract[] {
		const aliases = this._aliases;
		const suites = aliases.suite_collector.suites(this._options.source_file);
		const violations = this.hidden_operation_violations();
		violations.push(...this.suite_policy_violations({ aliases, suites }));
		violations.push(
			...this.execution_dependency_violations({
				suite_collector: aliases.suite_collector,
				ordered_suites: suites,
			}),
		);
		violations.push(...this.test_type_violations({ aliases, test_suites: suites }));
		return violations;
	}
}
