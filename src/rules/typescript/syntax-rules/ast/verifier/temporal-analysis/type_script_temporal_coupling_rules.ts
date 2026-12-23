import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptTemporalCoupling } from "src/rules/typescript/syntax-rules/ast/verifier/temporal-analysis/type_script_temporal_coupling";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptTemporalCouplingContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _method order analysis_, _source analysis caching_. **/
export class TypeScriptTemporalCouplingRules implements ASTSourceRuleContract {
	private readonly _analyses: WeakMap<ts.SourceFile, TypeScriptTemporalCouplingContract>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _operation order state_. **/
	private analysis(request: TypeScriptNodeVerificationRequest): TypeScriptTemporalCouplingContract {
		const source_file = request.context.state().source.source_file;
		const cached = this._analyses.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const analysis: TypeScriptTemporalCouplingContract = new TypeScriptTemporalCoupling(source_file, this._typescript);
		this._analyses.set(source_file, analysis);
		return analysis;
	}

	/** Responsibilities: _temporal coupling rule initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._analyses = new WeakMap();
	}

	/** Responsibilities: _temporal coupling rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _class state protocol dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { context, node } = request;
		context.state().analysis.stage_timer.measure("rule.temporal-coupling.typescript", () => {
			this._typescript.declaration_structure.class_declaration(node).visit(
				(class_declaration) => {
					const source_state = context.state().source;
					if (source_state.test_file) {
						return;
					}
					const violations: ViolationContract[] = [];
					this.analysis(request).append_class(violations, source_state.file, class_declaration);
					for (const violation of violations) {
						context.append_violation(violation);
					}
				},
				() => {
					// Non-class nodes have no temporal coupling diagnostics.
				},
			);
		});
	}
}
