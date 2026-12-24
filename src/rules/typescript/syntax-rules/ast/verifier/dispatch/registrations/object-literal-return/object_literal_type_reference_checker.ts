import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptTypeNameLookupContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _contract type reference checking_, _nested type traversal_. **/
export class ObjectLiteralTypeReferenceChecker {
	private readonly _contract_names: TypeScriptTypeNameLookupContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _type reference name_. **/
	private type_name(node: ts.EntityName): string {
		return this._typescript.syntax.identifier(node).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.syntax.qualified_name(node).visit(
					(qualified_name) => qualified_name.right.text,
					() => "",
				),
		);
	}

	/** Responsibilities: _composite contract type detection_. **/
	private composite_type_contains(node: ts.TypeNode): boolean {
		const union_contains = this._typescript.type_syntax.union_type_node(node).visit(
			(union) => union.types.some((part) => this.contains(part)),
			() => false,
		);
		if (union_contains) {
			return true;
		}
		const intersection_contains = this._typescript.type_syntax.intersection_type_node(node).visit(
			(intersection) => intersection.types.some((part) => this.contains(part)),
			() => false,
		);
		if (intersection_contains) {
			return true;
		}
		return this._typescript.type_syntax.parenthesized_type_node(node).visit(
			(parenthesized) => this.contains(parenthesized.type),
			() => false,
		);
	}

	/** Responsibilities: _contract name lookup context_. **/
	public constructor(
		contract_names: TypeScriptTypeNameLookupContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._contract_names = contract_names;
		this._typescript = typescript;
	}

	/** Responsibilities: _contract type name lookup_. **/
	public contains_name(node: ts.EntityName): boolean {
		return this._contract_names.contains(this.type_name(node));
	}

	/** Responsibilities: _nested contract type detection_. **/
	public contains(node: ts.TypeNode): boolean {
		return this._typescript.type_syntax.type_reference_node(node).visit(
			(reference) => {
				if (this.contains_name(reference.typeName)) {
					return true;
				}
				const arguments_list = reference.typeArguments;
				if (arguments_list === undefined) {
					return false;
				}
				return arguments_list.some((argument) => this.contains(argument));
			},
			() => this.composite_type_contains(node),
		);
	}
}
