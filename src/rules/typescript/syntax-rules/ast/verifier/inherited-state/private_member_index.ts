import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _private member ownership_, _private declaration inventory_. **/
export class PrivateMemberIndex {
	private readonly _source_file: ts.SourceFile;
	private readonly _modifiers: TypeScriptAstModifierAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _private_keyword: ts.SyntaxKind;
	private readonly _private_member_keys: Set<string>;
	private readonly _names: Set<string>;
	private readonly _owner_by_name: Map<string, string>;

	/** Responsibilities: _private declaration names_. **/
	private private_names(member: ts.ClassElement): string[] {
		if (member.name === undefined) {
			return [];
		}
		const private_identifier = member.name.kind === ts.SyntaxKind.PrivateIdentifier;
		const modifiers = this._modifiers.modifiers(member);
		const has_private_modifier = modifiers.some((modifier) => modifier.kind === this._private_keyword);
		if (!private_identifier && !has_private_modifier) {
			return [];
		}
		return [member.name.getText(this._source_file)];
	}

	/** Responsibilities: _private owner inventory_. **/
	private append_owners(owner: string, names: ReadonlySet<string>): void {
		for (const name of names) {
			this._names.add(name);
			const existing_owner = this._owner_by_name.get(name);
			if (existing_owner === undefined) {
				this._owner_by_name.set(name, owner);
			} else if (existing_owner !== owner) {
				this._owner_by_name.set(name, "");
			}
		}
	}

	/** Responsibilities: _private member indexing_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._modifiers = ast_adapters.compiler.modifiers;
		this._callables = ast_adapters.declarations.callables;
		this._private_keyword = ts.SyntaxKind.PrivateKeyword;
		this._private_member_keys = new Set();
		this._names = new Set();
		this._owner_by_name = new Map();
	}

	/** Responsibilities: _private class indexing_. **/
	public append_class(candidate: ts.Node): void {
		if (!this._callables.is_class_like(candidate)) {
			return;
		}
		const declaration_name = candidate.name;
		if (declaration_name === undefined) {
			return;
		}
		const name = declaration_name.text;
		const private_names = new Set(candidate.members.flatMap((member) => this.private_names(member)));
		if (private_names.size === 0) {
			return;
		}
		for (const private_name of private_names) {
			this._private_member_keys.add(`${name.length}:${name}${private_name}`);
		}
		this.append_owners(name, private_names);
	}

	/** Responsibilities: _private member presence_. **/
	public contains_members(): boolean {
		return this._private_member_keys.size > 0;
	}

	/** Responsibilities: _private name inventory_. **/
	public names(): ReadonlySet<string> {
		return this._names;
	}

	/** Responsibilities: _private owner lookup_. **/
	public owner(name: string): string {
		return this._owner_by_name.get(name) ?? "";
	}

	/** Responsibilities: _external private access_. **/
	public external_access(name: string, target_owner: string, current_owner: string): boolean {
		if (target_owner === "" || target_owner === current_owner || name === "") {
			return false;
		}
		return this._private_member_keys.has(`${target_owner.length}:${target_owner}${name}`);
	}
}
