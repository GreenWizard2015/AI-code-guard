import { InterfaceExtensionResult } from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass_types";
import type {
	DeclarationExtensionQuery,
	DirectBaseComparison,
	InheritanceQuery,
	InheritanceStateQuery,
	IntersectionCheck,
	TypeReferenceTraversal,
} from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass_types";
import ts from "typescript";

/** Responsibilities: _union branch contract analysis_, _interface extension analysis_. **/

export class UnionInheritanceAnalysis {
	private readonly _reference_names: WeakMap<ts.Node, string>;

	/** Responsibilities: _type reference name_. **/
	private reference_name(candidate_type: ts.Node): string {
		const cached = this._reference_names.get(candidate_type);
		if (cached !== undefined) {
			return cached;
		}
		let current_type = candidate_type;
		while (ts.isParenthesizedTypeNode(current_type)) {
			current_type = current_type.type;
		}
		let reference = "";
		if (ts.isTypeReferenceNode(current_type)) {
			reference = current_type.typeName.getText(candidate_type.getSourceFile());
		} else if (ts.isExpressionWithTypeArguments(current_type)) {
			reference = current_type.expression.getText(candidate_type.getSourceFile());
		}
		this._reference_names.set(candidate_type, reference);
		return reference;
	}

	/** Responsibilities: _intersection contract detection_. **/
	private has_added_contract(check: IntersectionCheck): boolean {
		const target_name = this.reference_name(check.target_type);
		const includes_target = check.intersection.types.some((candidate_type) => {
			return this.reference_name(candidate_type) === target_name;
		});
		if (!includes_target) {
			return false;
		}
		return check.intersection.types.some((candidate_type) => ts.isTypeLiteralNode(candidate_type));
	}

	/** Responsibilities: _interface extension lookup_. **/
	private interface_extension(query: TypeReferenceTraversal): InterfaceExtensionResult {
		const interface_name = this.reference_name(query.candidate_type);
		if (interface_name.length === 0 || query.visited.has(interface_name)) {
			return InterfaceExtensionResult.Unrelated;
		}
		for (const statement of query.candidate_type.getSourceFile().statements) {
			if (!ts.isInterfaceDeclaration(statement) || statement.name.text !== interface_name) {
				continue;
			}
			const visited = new Set(query.visited);
			visited.add(interface_name);
			return this.extension_for_declaration({
				declaration: statement,
				target_type: query.target_type,
				visited,
			});
		}
		return InterfaceExtensionResult.Unrelated;
	}

	/** Responsibilities: _interface inheritance evaluation_. **/
	private extension_for_declaration(query: DeclarationExtensionQuery): InterfaceExtensionResult {
		const heritage_clauses = query.declaration.heritageClauses;
		if (heritage_clauses === undefined) {
			return InterfaceExtensionResult.Unrelated;
		}
		const extension_clauses = heritage_clauses.filter((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword);
		const direct_result = this.direct_extension_result({
			declaration: query.declaration,
			clauses: extension_clauses,
			source_file: query.declaration.getSourceFile(),
			target_type: query.target_type,
		});
		if (direct_result !== InterfaceExtensionResult.Unrelated) {
			return direct_result;
		}
		return this.inherited_state({
			clauses: extension_clauses,
			target_type: query.target_type,
			visited: query.visited,
			declaration: query.declaration,
		});
	}

	/** Responsibilities: _direct extension result_. **/
	private direct_extension_result(query: DirectBaseComparison): InterfaceExtensionResult {
		if (!this.directly_extends_base(query)) {
			return InterfaceExtensionResult.Unrelated;
		}
		if (query.declaration.members.length > 0) {
			return InterfaceExtensionResult.BaseExtended;
		}
		return InterfaceExtensionResult.BaseOnly;
	}

	/** Responsibilities: _direct base resolution_. **/
	private directly_extends_base(query: DirectBaseComparison): boolean {
		const target_name = this.reference_name(query.target_type);
		for (const clause of query.clauses) {
			for (const heritage_type of clause.types) {
				const heritage_name = heritage_type.expression.getText(query.source_file);
				if (heritage_name === target_name) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _inherited extension state_. **/
	private inherited_state(query: InheritanceStateQuery): InterfaceExtensionResult {
		const inherited_states = this.inherited_states({
			clauses: query.clauses,
			target_type: query.target_type,
			visited: query.visited,
		});
		const inherited_base = inherited_states.some((state) => state !== InterfaceExtensionResult.Unrelated);
		if (!inherited_base) {
			return InterfaceExtensionResult.Unrelated;
		}
		const inherited_contract = inherited_states.some((state) => state === InterfaceExtensionResult.BaseExtended);
		const declaration_adds_members = query.declaration.members.length > 0;
		if (declaration_adds_members || inherited_contract) {
			return InterfaceExtensionResult.BaseExtended;
		}
		return InterfaceExtensionResult.BaseOnly;
	}

	/** Responsibilities: _inherited extension traversal_. **/
	private inherited_states(query: InheritanceQuery): InterfaceExtensionResult[] {
		const states: InterfaceExtensionResult[] = [];
		for (const clause of query.clauses) {
			for (const heritage_type of clause.types) {
				states.push(
					this.interface_extension({
						candidate_type: heritage_type,
						target_type: query.target_type,
						visited: query.visited,
					}),
				);
			}
		}
		return states;
	}

	/** Responsibilities: _inheritance analysis initialization_. **/
	public constructor() {
		this._reference_names = new WeakMap<ts.Node, string>();
	}

	/** Responsibilities: _intersection branch analysis_. **/
	public intersection_bypass(intersection_union: ts.UnionTypeNode): boolean {
		const target_type = intersection_union.types.find(
			(candidate_type) => this.reference_name(candidate_type).length > 0,
		);
		if (target_type === undefined) {
			return false;
		}
		for (const candidate_type of intersection_union.types) {
			let current_type = candidate_type;
			while (ts.isParenthesizedTypeNode(current_type)) {
				current_type = current_type.type;
			}
			if (ts.isIntersectionTypeNode(current_type)) {
				return this.has_added_contract({ intersection: current_type, target_type });
			}
		}
		return false;
	}

	/** Responsibilities: _interface branch analysis_. **/
	public inherited_bypass(interface_union: ts.UnionTypeNode): boolean {
		const target_type = interface_union.types.find((candidate_type) => this.reference_name(candidate_type).length > 0);
		if (target_type === undefined) {
			return false;
		}
		return interface_union.types.some(
			(candidate_type) =>
				this.interface_extension({
					candidate_type,
					target_type,
					visited: new Set<string>(),
				}) === InterfaceExtensionResult.BaseExtended,
		);
	}
}
