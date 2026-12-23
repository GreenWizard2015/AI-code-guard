import type {
	PrivateAccessAnalysisContract,
	PrivateAccessAnalysisOptions,
} from "src/contracts/types/type_script_rule_group_types";
import type { RuleContextContract } from "src/linting/types";
import type { NodePathAdapterProtocol } from "src/node_adapter_protocols";
import type { TypeScriptAstNodeObserverRegistryConstructorContract } from "src/parser/analysis/protocols";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptFilePrivateMemberDependencies } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/type_script_file_private_member_dependencies";
import { PrivateAccessAnalysis } from "src/rules/typescript/syntax-rules/ast/verifier/inherited-state/private_access_analysis";
import type { CallablePrivateAccessAnalysisFinalizer } from "src/runtime_types";
import type { PrivateMemberAnalysisDependencies } from "src/runtime_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";

/** Responsibilities: _context scoped access analysis_, _analysis lifecycle_. **/
export class TypeScriptFilePrivateMemberAnalysisAssembly {
	private readonly _analysis_by_context: WeakMap<RuleContextContract, PrivateAccessAnalysisContract>;
	private readonly _registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _path_adapter: NodePathAdapterProtocol;

	/** Responsibilities: _private access analysis creation_. **/
	private create_analysis(
		context: RuleContextContract,
		dependencies: PrivateMemberAnalysisDependencies,
	): PrivateAccessAnalysisContract {
		const state = context.state();
		const options: PrivateAccessAnalysisOptions = {
			source_file: state.source.source_file,
			static_expression_operations: dependencies.static_expression_operations,
			traversal: state.analysis.traversal,
			ast_adapters: this._ast_adapters,
			path_adapter: this._path_adapter,
			traversal_adapter: this._ast_adapters.compiler.traversal,
			stage_timer: state.analysis.stage_timer,
		};
		return new PrivateAccessAnalysis(options, dependencies.member_keys, this._registry_constructor);
	}

	/** Responsibilities: _context analysis cache lookup_. **/
	private analysis(context: RuleContextContract): PrivateAccessAnalysisContract {
		const cached = this._analysis_by_context.get(context);
		if (cached !== undefined) {
			return cached;
		}
		const dependency_provider = new TypeScriptFilePrivateMemberDependencies(
			this._ast_adapters,
			new TypeScriptExpressionNames(),
		);
		const dependencies: PrivateMemberAnalysisDependencies = {
			static_expression_operations: dependency_provider.static_expression_operations(),
			member_keys: dependency_provider.member_keys(),
		};
		const analysis = this.create_analysis(context, dependencies);
		this._analysis_by_context.set(context, analysis);
		return analysis;
	}

	/** Responsibilities: _analysis dependency setup_. **/
	public constructor(
		registry_constructor: TypeScriptAstNodeObserverRegistryConstructorContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
		path_adapter: NodePathAdapterProtocol,
	) {
		this._analysis_by_context = new WeakMap();
		this._registry_constructor = registry_constructor;
		this._ast_adapters = ast_adapters;
		this._path_adapter = path_adapter;
	}

	/** Responsibilities: _private member node collection_. **/
	public append_node(request: TypeScriptNodeVerificationRequest): void {
		this.analysis(request.context).append_node(request.node);
	}

	/** Responsibilities: _context analysis finalization_. **/
	public finalize_source(
		request: TypeScriptSourceVerificationRequest,
		finalize: CallablePrivateAccessAnalysisFinalizer,
	): void {
		const { context } = request;
		const analysis = this._analysis_by_context.get(context);
		this._analysis_by_context.delete(context);
		if (analysis === undefined) {
			return;
		}
		finalize(analysis);
	}
}
