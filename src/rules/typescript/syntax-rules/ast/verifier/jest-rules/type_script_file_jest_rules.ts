import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { TEST_PATH_SUFFIXES } from "src/constants";
import type { RuleContextContract } from "src/linting/types";
import type { ViolationContract } from "src/reporting_protocols";
import { JestBindingIndex } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_binding_index";
import { JestTestRules } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/jest_test_rule_composition";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _Jest source test rules_, _test module contracts_. **/
export class TypeScriptFileJestRules implements ASTSourceRuleContract {
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expression_names: ExpressionNamesContract;

	/** Responsibilities: _Jest violations collection_, _Jest violations publication_. **/
	private append_violations(context: RuleContextContract, file: string, source_file: ts.SourceFile): void {
		const { module_resolver, stage_timer } = context.state().analysis;
		stage_timer.measure("file-analysis.typescript.script-rule.jest", () => {
			const violations: ViolationContract[] = [];
			const jest_rules = new JestTestRules({
				file,
				source_file,
				bindings: new JestBindingIndex(source_file, this._ast_adapters),
				stage_timer,
				ast_adapters: this._ast_adapters,
				expression_names: this._expression_names,
			});
			jest_rules.append_violations(violations, module_resolver);
			for (const violation of violations) {
				context.append_violation(violation);
			}
		});
	}

	/** Responsibilities: _Jest source rule initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies, expression_names: ExpressionNamesContract) {
		this._ast_adapters = ast_adapters;
		this._named_declarations = ast_adapters.declarations.named;
		this._expression_names = expression_names;
	}

	/** Responsibilities: _test path eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _Jest test file policy_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (!this._named_declarations.is_source_file(request.node)) {
			return;
		}
		const { context } = request;
		const { file, source_file } = context.state().source;
		if (!TEST_PATH_SUFFIXES.typescript.some((suffix) => file.endsWith(suffix))) {
			return;
		}
		this.append_violations(context, file, source_file);
	}
}
