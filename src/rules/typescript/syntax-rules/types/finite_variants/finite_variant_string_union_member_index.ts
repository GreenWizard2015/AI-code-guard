import type { FiniteVariantMembers, FiniteVariantSourceIndex } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _string union analysis_, _finite variant source indexing_. **/
export class FiniteVariantStringUnionMemberIndex {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _string literal member lookup_. **/
	private append_string_literal(member: ts.TypeNode, values: FiniteVariantMembers): boolean {
		return this._typescript.type_syntax.literal_type_node(member).visit(
			(literal_type) =>
				this._typescript.syntax.string_literal(literal_type.literal).visit(
					(string_literal) => {
						values.add(string_literal.text);
						return true;
					},
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _string union index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
	}

	/** Responsibilities: _string union member collection_. **/
	public members(type_node: ts.TypeNode): FiniteVariantMembers {
		const members = this._typescript.type_syntax.union_type_node(type_node).visit(
			(union_type) => union_type.types,
			(): readonly ts.TypeNode[] => [type_node],
		);
		const values: FiniteVariantMembers = new Set();
		for (const member of members) {
			if (!this.append_string_literal(member, values)) {
				return new Set();
			}
		}
		return values;
	}

	/** Responsibilities: _type member indexing_. **/
	public append(type_node: ts.TypeNode, name: string, index: FiniteVariantSourceIndex): void {
		const values = this.members(type_node);
		if (values.size > 0) {
			index.members.set(name, values);
		}
	}
}
