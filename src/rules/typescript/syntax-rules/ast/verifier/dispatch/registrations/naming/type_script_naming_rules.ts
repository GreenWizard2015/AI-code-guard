import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { NamingSupport } from "src/rules/naming_support";
import { TypeScriptNamingCandidateEligibility } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/type_script_naming_candidate_eligibility";
import { TypeScriptNamingCandidates } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/type_script_naming_candidates";
import { TypeScriptNamingCandidateKind } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type { NamingIndexAnalysisContract } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/naming/types";
import type { RuleContextContract } from "src/linting/types";
import type { NamingMatches, NamingScope } from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";

/** Responsibilities: _declaration naming diagnostics_, _numeric identifier diagnostics_. **/
export class TypeScriptNamingRules implements ASTSourceRuleContract {
	private readonly _index_analysis: NamingIndexAnalysisContract;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _eligibility: TypeScriptNamingCandidateEligibility;
	private readonly _candidates: TypeScriptNamingCandidates;

	/** Responsibilities: _naming violation reporting_. **/
	private append_matches(context: RuleContextContract, scope: NamingScope, matches: NamingMatches): void {
		const violations: ViolationContract[] = [];
		const naming = new NamingSupport(
			scope.file,
			matches.symbols,
			scope.classes,
			matches.declarations,
			context.state().analysis.stage_timer,
		);
		if (matches.symbols.length > 0) {
			naming.append_symbol_violations(violations);
			naming.report_symbol_numbers(violations);
		}
		if (matches.declarations.length > 0) {
			naming.append_type_violations(violations);
			naming.report_declaration_numbers(violations);
		}
		for (const violation of violations) {
			context.append_violation(violation);
		}
	}

	/** Responsibilities: _declaration naming diagnostics_. **/
	private verify_uncached(request: TypeScriptNodeVerificationRequest): void {
		if (this._named_declarations.is_source_file(request.node)) {
			return;
		}
		if (this._eligibility.candidate_kind(request.node) === TypeScriptNamingCandidateKind.None) {
			return;
		}
		const state = request.context.state();
		const source_file = state.source.source_file;
		const index = this._index_analysis.index(source_file, state.source.normalized_ast);
		const candidates = this._candidates.candidates_for(request.node);
		const matches = this._index_analysis.index_candidates(candidates, index);
		this.append_matches(request.context, { file: state.source.file, classes: index.classes }, matches);
	}

	/** Responsibilities: _naming rule dependencies_. **/
	public constructor(index_analysis: NamingIndexAnalysisContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._index_analysis = index_analysis;
		this._named_declarations = ast_adapters.declarations.named;
		this._eligibility = new TypeScriptNamingCandidateEligibility(ast_adapters);
		this._candidates = new TypeScriptNamingCandidates(ast_adapters, this._eligibility);
	}

	/** Responsibilities: _naming rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _declaration node naming verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const replayed = request.context.cached_rule_results(TypeScriptNamingRules.name, request.node, () =>
			this.verify_uncached(request),
		);
		if (replayed) {
			return;
		}
		this.verify_uncached(request);
	}
}
