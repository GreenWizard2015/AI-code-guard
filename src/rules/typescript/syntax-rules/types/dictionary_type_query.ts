import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _dictionary type lookup_, _nested type classification_. **/
export class DictionaryTypeQuery {
	private readonly _names: ReadonlySet<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _dictionary reference query_. **/
	private type_reference(type: ts.TypeReferenceNode): boolean {
		const name = this._typescript.syntax.identifier(type.typeName).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.syntax.qualified_name(type.typeName).visit(
					(qualified_name) => qualified_name.right.text,
					() => "",
				),
		);
		if (this._names.has(name)) {
			return true;
		}
		if (type.typeArguments === undefined) {
			return false;
		}
		for (const argument of type.typeArguments) {
			if (this.contains(argument)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _dictionary member search_. **/
	private composite_members(members: readonly ts.TypeNode[]): boolean {
		for (const member of members) {
			if (this.contains(member)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _nested type structure_. **/
	private nested_type_contains(type_node: ts.TypeNode): boolean {
		const composite = this._typescript.type_syntax.union_type_node(type_node).visit(
			(union) => this.composite_members(union.types),
			() =>
				this._typescript.type_syntax.intersection_type_node(type_node).visit(
					(intersection) => this.composite_members(intersection.types),
					() => false,
				),
		);
		if (composite) {
			return true;
		}
		return this._typescript.declaration_structure.type_operator_node(type_node).visit(
			(operator) => this.contains(operator.type),
			() =>
				this._typescript.type_syntax.parenthesized_type_node(type_node).visit(
					(parenthesized) => this.contains(parenthesized.type),
					() => false,
				),
		);
	}

	/** Responsibilities: _dictionary query initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies, names: ReadonlySet<string>) {
		this._typescript = typescript;
		this._names = names;
	}

	/** Responsibilities: _dictionary type literal classification_. **/
	public dictionary_literal(type_node: ts.TypeNode): boolean {
		return this._typescript.type_syntax.type_literal_node(type_node).visit(
			(type_literal) =>
				type_literal.members.some((member) =>
					this._typescript.callable_declaration.method_signature(member).visit(
						() => true,
						() =>
							this._typescript.callable_declaration.call_signature_declaration(member).visit(
								() => true,
								() => false,
							),
					),
				),
			() => false,
		);
	}

	/** Responsibilities: _nested dictionary type detection_. **/
	public contains(candidate: ts.TypeNode): boolean {
		if (this.dictionary_literal(candidate)) {
			return true;
		}
		if (
			this._typescript.type_syntax.type_reference_node(candidate).visit(
				(reference) => this.type_reference(reference),
				() => false,
			)
		) {
			return true;
		}
		if (
			this._typescript.type_syntax.array_type_node(candidate).visit(
				(array) => this.contains(array.elementType),
				() => false,
			)
		) {
			return true;
		}
		return this.nested_type_contains(candidate);
	}
}
