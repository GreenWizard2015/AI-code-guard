import type {
	FiniteVariantDiscriminatedUnionIndexContract,
	FiniteVariantLiteralFieldIndex,
	FiniteVariantLiteralFields,
	FiniteVariantMembers,
	FiniteVariantSourceIndex,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _literal tag extraction_, _discriminated union resolution_. **/
export class FiniteVariantDiscriminatedUnionIndex implements FiniteVariantDiscriminatedUnionIndexContract {
	private readonly _literal_fields: FiniteVariantLiteralFieldIndex;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _literal tag property extraction_. **/
	private literal_properties(type_declaration: ts.Node): FiniteVariantLiteralFields {
		return this._typescript.type_syntax.type_literal_node(type_declaration).visit<FiniteVariantLiteralFields>(
			(literal) => this.literal_fields(literal.members),
			() =>
				this._typescript.callable_declaration.interface_declaration(type_declaration).visit<FiniteVariantLiteralFields>(
					(interface_declaration) => this.literal_fields(interface_declaration.members),
					() => new Map(),
				),
		);
	}

	/** Responsibilities: _literal fields_. **/
	private literal_fields(members: readonly ts.TypeElement[]): FiniteVariantLiteralFields {
		const properties = new Map<string, string>();
		for (const member of members) {
			this.append_literal_property(properties, member);
		}
		return properties;
	}

	/** Responsibilities: _literal field registration_. **/
	private append_literal_property(properties: Map<string, string>, member: ts.TypeElement): void {
		this._typescript.member_declaration.property_signature(member).visit(
			(property) => {
				if (property.type === undefined || property.name === undefined) {
					return;
				}
				this._typescript.type_syntax.literal_type_node(property.type).visit(
					(literal_type) =>
						this._typescript.syntax.string_literal(literal_type.literal).visit(
							(literal) => properties.set(property.name.getText().replaceAll(/["']/gu, ""), literal.text),
							() => undefined,
						),
					() => undefined,
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _union branch tag properties_. **/
	private branch_properties(union_member: ts.TypeNode): FiniteVariantLiteralFields {
		return this._typescript.type_syntax.type_literal_node(union_member).visit(
			() => this.literal_properties(union_member),
			() => {
				const branch_name = this._typescript.type_syntax.type_reference_node(union_member).visit(
					(reference) =>
						this._typescript.syntax.identifier(reference.typeName).visit(
							(identifier) => identifier.text,
							() => "",
						),
					() => "",
				);
				if (branch_name.length > 0) {
					const fields = this._literal_fields.get(branch_name);
					if (fields !== undefined) {
						return fields;
					}
				}
				return new Map();
			},
		);
	}

	/** Responsibilities: _common discriminator value collection_. **/
	private append_branch_values(
		branch: FiniteVariantLiteralFields,
		candidates: Map<string, FiniteVariantMembers>,
	): void {
		for (const [name, value] of branch) {
			const values = candidates.get(name);
			if (values !== undefined) {
				values.add(value);
			}
		}
	}

	/** Responsibilities: _common discriminator name selection_. **/
	private candidate_names(branch_fields: readonly FiniteVariantLiteralFields[]): Set<string> {
		const names = new Set<string>();
		let initialized = false;
		for (const branch of branch_fields) {
			if (!initialized) {
				for (const name of branch.keys()) {
					names.add(name);
				}
				initialized = true;
				continue;
			}
			for (const name of names) {
				if (!branch.has(name)) {
					names.delete(name);
				}
			}
		}
		return names;
	}

	/** Responsibilities: _distinct discriminator values_. **/
	private candidate_values(branches: readonly FiniteVariantLiteralFields[]): Map<string, FiniteVariantMembers> {
		const candidate_names = this.candidate_names(branches);
		const candidates = new Map<string, FiniteVariantMembers>();
		for (const name of candidate_names) {
			candidates.set(name, new Set());
		}
		for (const branch of branches) {
			this.append_branch_values(branch, candidates);
		}
		return candidates;
	}

	/** Responsibilities: _finite union branch resolution_. **/
	private union_branches(union_declaration: ts.Node): FiniteVariantLiteralFields[] {
		return this._typescript.member_declaration.type_alias_declaration(union_declaration).visit(
			(alias) =>
				this._typescript.type_syntax.union_type_node(alias.type).visit(
					(union) => {
						const branches = union.types.map((member) => this.branch_properties(member));
						for (const branch of branches) {
							if (branch.size === 0) {
								return [];
							}
						}
						return branches;
					},
					() => [],
				),
			() => [],
		);
	}

	/** Responsibilities: _single union discriminant registration_. **/
	private append_union(union_candidate: ts.Node, source_index: FiniteVariantSourceIndex): void {
		this._typescript.member_declaration.type_alias_declaration(union_candidate).visit(
			(alias) => {
				const branches = this.union_branches(alias);
				if (branches.length >= 2) {
					this.append_discriminant(alias, source_index, branches);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _discriminant registration_. **/
	private append_discriminant(
		union_candidate: ts.TypeAliasDeclaration,
		source_index: FiniteVariantSourceIndex,
		branches: readonly FiniteVariantLiteralFields[],
	): void {
		const candidates = this.candidate_values(branches);
		if (candidates.size !== 1) {
			return;
		}
		for (const [name, values] of candidates) {
			if (values.size !== branches.length) {
				return;
			}
			source_index.members.set(union_candidate.name.text, values);
			source_index.discriminants.set(union_candidate.name.text, name);
		}
	}

	/** Responsibilities: _index state initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._literal_fields = new Map();
		this._typescript = typescript;
	}

	/** Responsibilities: _source discriminator index reset_. **/
	public reset_source(): void {
		this._literal_fields.clear();
	}

	/** Responsibilities: _source literal declaration collection_. **/
	public append_literals(node: ts.Node): void {
		this._typescript.member_declaration.type_alias_declaration(node).visit(
			(alias) =>
				this._typescript.type_syntax.type_literal_node(alias.type).visit(
					(literal) => this._literal_fields.set(alias.name.text, this.literal_properties(literal)),
					() => undefined,
				),
			() =>
				this._typescript.callable_declaration.interface_declaration(node).visit(
					(interface_declaration) =>
						this._literal_fields.set(interface_declaration.name.text, this.literal_properties(interface_declaration)),
					() => undefined,
				),
		);
	}

	/** Responsibilities: _source discriminated union collection_. **/
	public append_unions(union_declarations: readonly ts.TypeAliasDeclaration[], index: FiniteVariantSourceIndex): void {
		for (const declaration of union_declarations) {
			this.append_union(declaration, index);
		}
	}
}
