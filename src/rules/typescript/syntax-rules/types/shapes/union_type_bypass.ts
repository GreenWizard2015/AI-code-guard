import type { IntersectionCheck } from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass_types";
import { UnionTypeInheritanceAnalysis } from "src/rules/typescript/syntax-rules/types/shapes/union_type_inheritance_analysis";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _union contract detection_, _union contract bypass analysis_. **/
export class UnionTypeBypass {
	private readonly _supported_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _inheritance: UnionTypeInheritanceAnalysis;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _intersection contract detection_. **/
	private has_added_contract(check: IntersectionCheck): boolean {
		const target_name = this._inheritance.reference_name(check.target_type);
		const includes_target = check.intersection.types.some(
			(candidate_type) => this._inheritance.reference_name(candidate_type) === target_name,
		);
		if (!includes_target) {
			return false;
		}
		return check.intersection.types.some((candidate_type) =>
			this._typescript.type_syntax.type_literal_node(candidate_type).visit(
				() => true,
				() => false,
			),
		);
	}

	/** Responsibilities: _parenthesized type removal_. **/
	private unwrapped_type(candidate_type: ts.TypeNode): ts.TypeNode {
		let current_type = candidate_type;
		let has_parentheses = true;
		while (has_parentheses) {
			has_parentheses = this._typescript.type_syntax.parenthesized_type_node(current_type).visit(
				(parenthesized_type) => {
					current_type = parenthesized_type.type;
					return true;
				},
				() => false,
			);
		}
		return current_type;
	}

	/** Responsibilities: _intersection candidate bypass_. **/
	private candidate_bypass(candidate_type: ts.TypeNode, target_type: ts.Node): number {
		const unwrapped = this.unwrapped_type(candidate_type);
		return this._typescript.type_syntax.intersection_type_node(unwrapped).visit(
			(intersection_type) => (this.has_added_contract({ intersection: intersection_type, target_type }) ? 1 : 0),
			() => -1,
		);
	}

	/** Responsibilities: _intersection branch analysis_. **/
	private intersection_bypass(intersection_union: ts.UnionTypeNode): boolean {
		const target_type = intersection_union.types.find(
			(candidate) => this._inheritance.reference_name(candidate).length > 0,
		);
		if (target_type === undefined) {
			return false;
		}
		for (const candidate_type of intersection_union.types) {
			const bypass_result = this.candidate_bypass(candidate_type, target_type);
			if (bypass_result !== -1) {
				return bypass_result === 1;
			}
		}
		return false;
	}

	/** Responsibilities: _union bypass initialization_. **/
	public constructor(supported_kinds: ReadonlySet<ts.SyntaxKind>, typescript: TypeScriptModuleAdapterDependencies) {
		this._supported_kinds = supported_kinds;
		this._typescript = typescript;
		this._inheritance = new UnionTypeInheritanceAnalysis(typescript);
	}

	/** Responsibilities: _supported union detection_. **/
	public union(node: ts.Node): boolean {
		if (!this._supported_kinds.has(node.kind)) {
			return false;
		}
		return node.getChildCount() > 0;
	}

	/** Responsibilities: _union contract bypass detection_. **/
	public bypass(node: ts.Node): boolean {
		if (!this.union(node)) {
			return false;
		}
		return this._typescript.type_syntax.union_type_node(node).visit(
			(union_type) => {
				if (union_type.types.length !== 2) {
					return false;
				}
				if (this.intersection_bypass(union_type)) {
					return true;
				}
				return this._inheritance.inherited_bypass(union_type);
			},
			() => false,
		);
	}
}
