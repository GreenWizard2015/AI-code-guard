import { ADAPTER_PROTOCOL_SUFFIX } from "src/constants";
import type { TypeScriptAdapterMemberIndexContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type { TypeScriptAdapterMemberQuery } from "src/rules/typescript_syntax_types";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _adapter protocol member lookup_, _adapter implementation recognition_. **/
export class TypeScriptAdapterMemberIndex implements TypeScriptAdapterMemberIndexContract {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _API predicate name classification_. **/
	private api_predicate_name(name: string): boolean {
		switch (name) {
			case "is_for_in":
			case "is_for_of":
			case "is_iteration_statement":
			case "is_object_pattern":
			case "is_type_alias":
			case "is_declaration_list":
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _protocol method name matching_. **/
	private method_matches(member: ts.Node, name: string): boolean {
		if (this._callables.is_method_declaration(member)) {
			return this._expressions.is_identifier(member.name) && member.name.text === name;
		}
		if (this._members.is_method_signature(member)) {
			return this._expressions.is_identifier(member.name) && member.name.text === name;
		}
		return false;
	}

	/** Responsibilities: _protocol member lookup_. **/
	private protocol_declares_member(query: TypeScriptAdapterMemberQuery, protocol_name: string): boolean {
		for (const statement of query.owner.getSourceFile().statements) {
			if (!this._named.is_interface_declaration(statement)) {
				continue;
			}
			if (statement.name.text !== protocol_name) {
				continue;
			}
			for (const member of statement.members) {
				if (this.method_matches(member, query.member_name)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _implemented protocol member resolution_. **/
	/** Responsibilities: _implemented protocol member lookup_. **/
	private implemented_member(query: TypeScriptAdapterMemberQuery): boolean {
		for (const heritage_clause of query.owner.heritageClauses ?? []) {
			if (heritage_clause.token !== ts.SyntaxKind.ImplementsKeyword) {
				continue;
			}
			for (const implemented_type of heritage_clause.types) {
				const protocol_name = implemented_type.expression.getText().split(".").at(-1) ?? "";
				if (!protocol_name.endsWith(ADAPTER_PROTOCOL_SUFFIX)) {
					continue;
				}
				if (this.protocol_declares_member(query, protocol_name)) {
					return true;
				}
			}
		}
		return false;
	}

	/** Responsibilities: _adapter member owner lookup_. **/
	private declared_protocol_member(owner: ts.Node, member_name: string): boolean {
		if (this._named.is_interface_declaration(owner)) {
			return owner.name.getText().endsWith(ADAPTER_PROTOCOL_SUFFIX);
		}
		if (!this._callables.is_class_like(owner)) {
			return false;
		}
		return this.implemented_member({ owner, member_name });
	}

	/** Responsibilities: _adapter member index dependencies_. **/
	public constructor(
		callables: TypeScriptAstCallableDeclarationAdapterProtocol,
		members: TypeScriptAstMemberDeclarationAdapterProtocol,
		named: TypeScriptAstNamedDeclarationAdapterProtocol,
		expressions: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._callables = callables;
		this._members = members;
		this._named = named;
		this._expressions = expressions;
	}

	/** Responsibilities: _API predicate member classification_. **/
	public api_predicate(candidate: ts.Node): boolean {
		let member = candidate;
		if (this._members.is_parameter(candidate)) {
			member = candidate.parent;
		}
		if (!this._callables.is_method_declaration(member) && !this._members.is_method_signature(member)) {
			return false;
		}
		if (!this._expressions.is_identifier(member.name)) {
			return false;
		}
		return this.api_predicate_name(member.name.text);
	}

	/** Responsibilities: _adapter protocol membership_. **/
	public protocol_member(candidate: ts.Node): boolean {
		let member = candidate;
		if (this._members.is_parameter(candidate)) {
			member = candidate.parent;
		}
		if (!this._callables.is_method_declaration(member) && !this._members.is_method_signature(member)) {
			return false;
		}
		if (!this._expressions.is_identifier(member.name)) {
			return false;
		}
		return this.declared_protocol_member(member.parent, member.name.text);
	}
}
