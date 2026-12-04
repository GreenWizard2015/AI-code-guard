import { UnionInheritanceAnalysis } from "src/rules/typescript/syntax-rules/types/shapes/union_inheritance_analysis";
import ts from "typescript";

/** Responsibilities: _union contract detection_, _intersection bypass classification_. **/
export class UnionTypeBypass {
	private readonly _supported_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _interface_extension: UnionInheritanceAnalysis;

	/** Responsibilities: _syntax kind initialization_. **/
	public constructor(supported_kinds: ReadonlySet<ts.SyntaxKind>) {
		this._supported_kinds = supported_kinds;
		this._interface_extension = new UnionInheritanceAnalysis();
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
		if (!this.union(node) || !ts.isUnionTypeNode(node)) {
			return false;
		}
		if (node.types.length !== 2) {
			return false;
		}
		const intersection_bypass = this._interface_extension.intersection_bypass(node);
		const inherited_bypass = this._interface_extension.inherited_bypass(node);
		if (intersection_bypass) {
			return true;
		}
		return inherited_bypass;
	}
}
