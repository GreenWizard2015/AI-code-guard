import { InterfaceExtensionResult } from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass_types";
import type {
	DeclarationExtensionQuery,
	DirectBaseComparison,
	InheritanceQuery,
	InheritanceStateQuery,
	TypeReferenceTraversal,
} from "src/rules/typescript/syntax-rules/types/shapes/union_type_bypass_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _union interface inheritance_, _type reference identity_. **/
export class UnionTypeInheritanceAnalysis {
	private readonly _reference_names: WeakMap<ts.Node, string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _named interface extension_. **/
	private interface_declaration_extension(
		query: TypeReferenceTraversal,
		interface_name: string,
		declaration: ts.InterfaceDeclaration,
	): InterfaceExtensionResult {
		if (declaration.name.text !== interface_name) {
			return InterfaceExtensionResult.Unrelated;
		}
		const visited = new Set(query.visited);
		visited.add(interface_name);
		return this.extension_for_declaration({ declaration, target_type: query.target_type, visited });
	}

	/** Responsibilities: _interface extension lookup_. **/
	private interface_extension(query: TypeReferenceTraversal): InterfaceExtensionResult {
		const interface_name = this.reference_name(query.candidate_type);
		if (interface_name.length === 0 || query.visited.has(interface_name)) {
			return InterfaceExtensionResult.Unrelated;
		}
		for (const statement of query.candidate_type.getSourceFile().statements) {
			let matched_interface = false;
			const result = this._typescript.declaration_structure.interface_declaration(statement).visit(
				(declaration) => {
					matched_interface = declaration.name.text === interface_name;
					return this.interface_declaration_extension(query, interface_name, declaration);
				},
				() => InterfaceExtensionResult.Unrelated,
			);
			if (matched_interface) {
				return result;
			}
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
				if (heritage_type.expression.getText(query.source_file) === target_name) {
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
		if (query.declaration.members.length > 0 || inherited_contract) {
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

	/** Responsibilities: _parenthesized type removal_. **/
	private unwrapped_type(candidate_type: ts.Node): ts.Node {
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

	/** Responsibilities: _type reference text_. **/
	private reference_text(type_node: ts.Node, source_file: ts.SourceFile): string {
		return this._typescript.type_syntax.type_reference_node(type_node).visit(
			(type_reference) => type_reference.typeName.getText(source_file),
			() =>
				this._typescript.syntax.expression_type_arguments(type_node).visit(
					(expression_args) => expression_args.expression.getText(source_file),
					() => "",
				),
		);
	}

	/** Responsibilities: _inheritance analysis initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._reference_names = new WeakMap<ts.Node, string>();
	}

	/** Responsibilities: _type reference name_. **/
	public reference_name(candidate_type: ts.Node): string {
		const cached = this._reference_names.get(candidate_type);
		if (cached !== undefined) {
			return cached;
		}
		const current_type = this.unwrapped_type(candidate_type);
		const source_file = candidate_type.getSourceFile();
		const reference = this.reference_text(current_type, source_file);
		this._reference_names.set(candidate_type, reference);
		return reference;
	}

	/** Responsibilities: _inherited contract extension_. **/
	public inherited_bypass(interface_union: ts.UnionTypeNode): boolean {
		const target_type = interface_union.types.find((candidate) => this.reference_name(candidate).length > 0);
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
