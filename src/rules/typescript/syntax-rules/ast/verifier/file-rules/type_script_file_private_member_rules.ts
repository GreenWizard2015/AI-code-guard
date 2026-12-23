import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { PrivateAccessAnalysisContract } from "src/contracts/types/type_script_rule_group_types";
import { RULE_IDS } from "src/linting/constants";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptFilePrivateMemberAnalysisAssembly } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_private_member_analysis_assembly";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _private member ownership_, _cross-owner access boundaries_. **/
export class TypeScriptFilePrivateMemberRules implements ASTSourceRuleContract {
	private readonly _analysis_assembly: TypeScriptFilePrivateMemberAnalysisAssembly;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _private access candidate classification_. **/
	private is_access_candidate(node: ts.Node): boolean {
		const is_class = this._typescript.declaration_structure.class_like(node).visit(
			() => true,
			() => false,
		);
		if (is_class) {
			return true;
		}
		const is_property = this._typescript.expression_shape.property_access_expression(node).visit(
			() => true,
			() => false,
		);
		if (is_property) {
			return true;
		}
		return this._typescript.expression_construction.element_access_expression(node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _private access verifier initialization_. **/
	public constructor(
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._typescript = ast_adapters.typescript;
		this._analysis_assembly = new TypeScriptFilePrivateMemberAnalysisAssembly(
			registry_constructor,
			ast_adapters,
			path_adapter,
		);
	}

	/** Responsibilities: _private member access policy_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (this.is_access_candidate(request.node)) {
			this._analysis_assembly.append_node(request);
		}
	}

	/** Responsibilities: _private member access reporting_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		this._analysis_assembly.finalize_source(request, (analysis: PrivateAccessAnalysisContract) => {
			context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.private_member}`, () => {
				context
					.state()
					.analysis.stage_timer.measure("file-analysis.typescript.script-rule.private-member-access", () => {
						const { file } = context.state().source;
						const violations: ViolationContract[] = [];
						analysis.append_private_access(violations, file);
						for (const violation of violations) {
							context.append_violation(violation);
						}
					});
			});
		});
	}

	/** Responsibilities: _private member eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.includes("class");
	}
}
