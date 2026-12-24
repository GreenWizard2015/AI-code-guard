import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import { TypeScriptHiddenGlobalStateIndex } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_hidden_global_state_index";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptGlobalCollectionRegistryContract,
	TypeScriptHiddenGlobalStateIndexContract,
} from "src/typescript_analysis_types";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";

/** Responsibilities: _hidden global rule_, _source lifecycle_. **/
export class TypeScriptFileHiddenGlobalRules implements ASTSourceRuleContract {
	private readonly _state_index: TypeScriptHiddenGlobalStateIndexContract;
	private readonly _collection_registry: TypeScriptGlobalCollectionRegistryContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _hidden global node collection_. **/
	private collect_node(request: TypeScriptNodeVerificationRequest): void {
		const { context, node } = request;
		const declaration_collected = this._typescript.member_declaration.variable_statement(node).visit(
			(statement) => {
				this._collection_registry.append_collection_declarations(statement, context.state().source.source_file);
				return true;
			},
			() => false,
		);
		if (declaration_collected) {
			return;
		}
		this._typescript.expression_construction.binary_expression(node).visit(
			(expression) => this._state_index.append_mutation({ context, mutation: expression }),
			() =>
				this._typescript.expression_construction.call_expression(node).visit(
					(expression) => this._state_index.append_mutation({ context, mutation: expression }),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _hidden global rule dependencies_. **/
	public constructor(
		collection_registry: TypeScriptGlobalCollectionRegistryContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._collection_registry = collection_registry;
		this._typescript = typescript;
		this._state_index = new TypeScriptHiddenGlobalStateIndex(this._collection_registry, this._typescript);
	}

	/** Responsibilities: _hidden global state policy_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { context, node } = request;
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.hidden_global_state}.typescript`, () => {
			this._typescript.syntax.source_file(node).visit(
				() => this._collection_registry.reset_source(),
				() => this.collect_node(request),
			);
		});
	}

	/** Responsibilities: _shared state source reporting_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.hidden_global_state}.typescript`, () => {
			const mutations = this._state_index.take_mutations({ context });
			if (mutations.length === 0) {
				this._collection_registry.reset_source();
				return;
			}
			if (context.state().source.test_file) {
				this._collection_registry.reset_source();
				return;
			}
			this._state_index.report_shared_state({ context, nodes: mutations });
			this._collection_registry.reset_source();
		});
	}

	/** Responsibilities: _source eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}
}
