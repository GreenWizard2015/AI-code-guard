import type {
	FiniteVariantEnumIndexContract,
	FiniteVariantMembers,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _static enum identity_, _alias-safe member collection_. **/
export class FiniteVariantEnumIndex implements FiniteVariantEnumIndexContract {
	private readonly _names: FiniteVariantMembers;
	private readonly _identities: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _explicit enum value resolution_. **/
	private explicit_identity(explicit_member: ts.EnumMember): string {
		const initializer = explicit_member.initializer;
		if (initializer === undefined) {
			return "";
		}
		return this._typescript.syntax.string_literal(initializer).visit(
			(literal) => `string:${literal.text}`,
			() =>
				this._typescript.syntax.numeric_literal(initializer).visit(
					(literal) => `number:${Number(literal.text)}`,
					() => "",
				),
		);
	}

	/** Responsibilities: _enum member identity resolution_. **/
	private member_identity(identity_member: ts.EnumMember, previous_identity: string): string {
		if (identity_member.initializer === undefined) {
			if (previous_identity.length === 0) {
				return "number:0";
			}
			if (!previous_identity.startsWith("number:")) {
				return "";
			}
			const previous_value = Number(previous_identity.slice("number:".length));
			return `number:${previous_value + 1}`;
		}
		return this.explicit_identity(identity_member);
	}

	/** Responsibilities: _enum identity registration_. **/
	private append_member_identity(candidate_member: ts.EnumMember, identity: string): boolean {
		if (identity.length === 0 || this._identities.has(identity)) {
			return false;
		}
		this._identities.add(identity);
		this._names.add(candidate_member.name.getText().replaceAll(/["']/gu, ""));
		return true;
	}

	/** Responsibilities: _enum member registration_. **/
	private append_member(member: ts.EnumMember, identity: string): boolean {
		const valid_name = this._typescript.syntax.identifier(member.name).visit(
			() => true,
			() =>
				this._typescript.syntax.string_literal(member.name).visit(
					() => true,
					() => false,
				),
		);
		if (!valid_name) {
			return false;
		}
		return this.append_member_identity(member, identity);
	}

	/** Responsibilities: _enum index state initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._names = new Set();
		this._identities = new Set();
		this._typescript = typescript;
	}

	/** Responsibilities: _enum member collection_. **/
	public read(node: ts.EnumDeclaration): void {
		this._names.clear();
		this._identities.clear();
		let previous_identity = "";
		for (const member of node.members) {
			const identity = this.member_identity(member, previous_identity);
			if (!this.append_member(member, identity)) {
				this._names.clear();
				this._identities.clear();
				return;
			}
			previous_identity = identity;
		}
	}

	/** Responsibilities: _distinct enum runtime values_. **/
	public members(): FiniteVariantMembers {
		return new Set(this._names);
	}
}
