import type { ASTVerifierContract } from "src/ast_verifier_protocols";
import { ASTVerifierRegistry } from "src/ast_verifier_registry";
import type { RecoveredRuleContextInput } from "src/contracts/protocols/lint_runtime_protocols";
import type {
	RecoveredSourceRuleAnalyzerContract,
	RecoveredSourceRuleAnalyzerOptions,
	RecoveredSourceRuleContextContract,
} from "src/linting/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptArrayStateRules } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_state_rules";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptSourceVerificationRequest } from "src/typescript_analysis_types";

/** Responsibilities: _recovered AST verification_, _diagnostic replay_. **/
export class RecoveredSourceRuleAnalyzer implements RecoveredSourceRuleAnalyzerContract {
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _typescript_ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;
	private readonly _apply_source_filters: boolean;
	private readonly _context: RecoveredSourceRuleContextContract;

	/** Responsibilities: _recovered AST verifier_. **/
	private verifier(source_text: string): ASTVerifierContract {
		const verifier_registry = new ASTVerifierRegistry(
			new TypeScriptArrayStateRules(new TypeScriptExpressionNames(), this._typescript_ast_adapters),
			this._registry_constructor,
			this._typescript_ast_adapters,
			this._path_adapter,
		);
		verifier_registry.initialize();
		if (this._apply_source_filters) {
			return verifier_registry.build(source_text);
		}
		return verifier_registry.unfiltered_verifier();
	}

	/** Responsibilities: _recovered source analysis_. **/
	public constructor(options: RecoveredSourceRuleAnalyzerOptions) {
		this._registry_constructor = options.registry_constructor;
		this._typescript_ast_adapters = options.typescript_ast_adapters;
		this._path_adapter = options.path_adapter;
		this._apply_source_filters = options.apply_source_filters;
		this._context = options.context;
	}

	/** Responsibilities: _recovered rule verification_, _diagnostic replay_. **/
	public analyze(input: RecoveredRuleContextInput): ViolationContract[] {
		const source_file = input.ast_file.source_file_node();
		const context = this._context.context_for(input);
		const verifier = this.verifier(source_file.text);
		const request: TypeScriptSourceVerificationRequest = {
			source_root: source_file,
			context,
			stage_timer: input.stage_timer,
		};
		verifier.verify_source_file(request);
		return input.violations;
	}
}
