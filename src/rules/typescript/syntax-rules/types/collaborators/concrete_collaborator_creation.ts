import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { ConcreteCollaboratorCreationAnalysis } from "src/rules/typescript/syntax-rules/types/collaborators/concrete_collaborator_creation_analysis";
import { TypeScriptCollaboratorTypeIndex } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_collaborator_type_index";
import type {
	ConcreteCollaboratorCreationAnalysisContract,
	TypeScriptCollaboratorTypeIndexContract,
	TypeScriptNameMap,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _concrete collaborator detection_, _analysis cache lifecycle_. **/
export class ConcreteCollaboratorCreation implements ASTSourceRuleContract {
	private readonly _contract_indexes: WeakMap<ts.SourceFile, TypeScriptCollaboratorTypeIndexContract>;
	private readonly _analyses: WeakMap<ts.SourceFile, ConcreteCollaboratorCreationAnalysisContract>;
	private readonly _adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _source analysis lookup_. **/
	private analysis(source_file: ts.SourceFile): ConcreteCollaboratorCreationAnalysisContract {
		let source_analysis = this._analyses.get(source_file);
		if (source_analysis === undefined) {
			source_analysis = new ConcreteCollaboratorCreationAnalysis(source_file, this._adapters);
			this._analyses.set(source_file, source_analysis);
		}
		return source_analysis;
	}

	/** Responsibilities: _contract-backed creation diagnosis_. **/
	private append_contract_usage(
		creation_candidate: ts.NewExpression,
		collaborator_class: string,
		context: RuleContextContract,
	): void {
		const source_file = context.state().source.source_file;
		let contract_index = this._contract_indexes.get(source_file);
		if (contract_index === undefined) {
			contract_index = new TypeScriptCollaboratorTypeIndex(source_file, context, this._adapters);
			contract_index.prepare();
			this._contract_indexes.set(source_file, contract_index);
		}
		const contracts = contract_index.for_class(collaborator_class);
		if (contracts.size === 0) {
			return;
		}
		this.report_usage(creation_candidate, collaborator_class, contracts, context);
	}

	/** Responsibilities: _contract usage reporting_. **/
	private report_usage(
		creation_candidate: ts.NewExpression,
		collaborator_class: string,
		contracts: TypeScriptNameMap,
		context: RuleContextContract,
	): void {
		const source_file = context.state().source.source_file;
		const analysis = this.analysis(source_file);
		const owning_method = analysis.owner(creation_candidate);
		if (!this._callables.is_method_declaration(owning_method)) {
			return;
		}
		const diagnosed = analysis.method_uses_contract(
			creation_candidate,
			owning_method,
			collaborator_class,
			contracts,
			context.state().analysis.module_resolver,
		);
		if (diagnosed) {
			context.for_node(creation_candidate).append_rule(RULE_IDS.concrete_collaborator_created_per_operation);
		}
	}

	/** Responsibilities: _contract analysis cache initialization_. **/
	public constructor(adapters: TypeScriptAstAdapterDependencies) {
		this._contract_indexes = new WeakMap();
		this._analyses = new WeakMap();
		this._adapters = adapters;
		this._expression_shape = adapters.expressions.shape;
		this._callables = adapters.declarations.callables;
	}

	/** Responsibilities: _collaborator rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _collaborator creation node dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const state = request.context.state();
		if (state.source.test_file) {
			return;
		}
		if (!this._expression_shape.is_new_expression(request.node)) {
			return;
		}
		const creation = request.node;
		state.analysis.stage_timer.measure("rule.concrete-collaborator-created-per-operation.typescript", () => {
			if (!this._expression_shape.is_identifier(creation.expression)) {
				return;
			}
			this.append_contract_usage(creation, creation.expression.text, request.context);
		});
	}
}
