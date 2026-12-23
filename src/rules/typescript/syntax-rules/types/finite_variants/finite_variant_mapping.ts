import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import { FiniteVariantDeclarationIndex } from "src/rules/typescript/syntax-rules/types/finite_variants/finite_variant_declaration_index";
import { FiniteVariantDiscriminatedUnionIndex } from "src/rules/typescript/syntax-rules/types/finite_variants/finite_variant_discriminated_union_index";
import { FiniteVariantEnumIndex } from "src/rules/typescript/syntax-rules/types/finite_variants/finite_variant_enum_index";
import { FiniteVariantSwitchAnalysis } from "src/rules/typescript/syntax-rules/types/finite_variants/finite_variant_switch_analysis";
import type { FiniteVariantSwitchAnalysisContract } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { FiniteVariantSourceNodes } from "src/typescript_analysis_types";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _finite variant declaration index_, _switch case mapping_. **/
export class FiniteVariantMapping implements ASTSourceRuleContract {
	private readonly _nodes_by_context: WeakMap<RuleContextContract, FiniteVariantSourceNodes>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _variant declaration inputs_, _switch analysis context_. **/
	private analysis(
		request: TypeScriptSourceVerificationRequest,
		nodes: readonly ts.Node[],
	): FiniteVariantSwitchAnalysisContract {
		const context = request.context;
		const declarations = new FiniteVariantDeclarationIndex(
			new FiniteVariantDiscriminatedUnionIndex(this._typescript),
			new FiniteVariantEnumIndex(this._typescript),
			this._typescript,
		);
		declarations.append_local(nodes);
		const source_file = context.state().source.source_file;
		declarations.append_imports(source_file, context);
		return new FiniteVariantSwitchAnalysis(
			declarations._members_by_type,
			declarations._discriminants_by_type,
			this._typescript,
		);
	}

	/** Responsibilities: _finite source node accumulation_. **/

	/** Responsibilities: _source node collection state_. **/
	private collected_nodes(context: RuleContextContract): FiniteVariantSourceNodes {
		let collected = this._nodes_by_context.get(context);
		if (collected === undefined) {
			collected = { declarations: [], switches: [] };
			this._nodes_by_context.set(context, collected);
		}
		return collected;
	}

	/** Responsibilities: _source-node collection_. **/
	private append_source_node(request: TypeScriptNodeVerificationRequest): void {
		const { context, node } = request;
		this._typescript.statement.switch_statement(node).visit(
			(statement) => this.collected_nodes(context).switches.push(statement),
			() => {
				const is_type_alias = this._typescript.member_declaration.type_alias_declaration(node).visit(
					() => true,
					() => false,
				);
				const is_enum = this._typescript.declaration_structure.enum_declaration(node).visit(
					() => true,
					() => false,
				);
				const is_interface = this._typescript.callable_declaration.interface_declaration(node).visit(
					() => true,
					() => false,
				);
				if (is_type_alias || is_enum || is_interface) {
					this.collected_nodes(context).declarations.push(node);
				}
			},
		);
	}

	/** Responsibilities: _finite-variant verifier initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._nodes_by_context = new WeakMap();
		this._typescript = typescript;
	}

	/** Responsibilities: _finite-variant rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _switch mapping node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (request.context.state().source.test_file) {
			return;
		}
		this.append_source_node(request);
	}

	/** Responsibilities: _finite variant source verification_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		const collected = this._nodes_by_context.get(context);
		this._nodes_by_context.delete(context);
		if (collected === undefined || collected.switches.length === 0) {
			return;
		}
		const analysis = this.analysis(request, collected.declarations);
		for (const node of collected.switches) {
			analysis.append_switch(node, context);
		}
	}
}
