import { NodeRuntimeAdapter } from "src/core/node_runtime_adapter";
import type { StoredAliasMemberExpression, TypeScriptStoredAliasDeclarationAdapters } from "src/model/types";
import type { StoredAliasDeclarationIndexContract, StoredAliasNames } from "src/parser/analysis/protocols";
import type { SourceAliasLookupCache } from "src/parser/types";
import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptMemberAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _source member alias matching_, _alias cache ownership_. **/
export class TypeScriptStoredAliasDeclarationIndex implements StoredAliasDeclarationIndexContract {
	private readonly _present_aliases: SourceAliasLookupCache;
	private readonly _absent_aliases: SourceAliasLookupCache;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;

	/** Responsibilities: _element member resolution_. **/
	private element_member_name(member: StoredAliasMemberExpression): string {
		if (!this._expressions.shape.is_element_access(member.expression)) {
			return "";
		}
		const argument = member.expression.argumentExpression;
		if (argument === undefined) {
			return "";
		}
		if (this._expressions.literals.is_string_literal(argument)) {
			return argument.text;
		}
		const template = this._expressions.literals.static_template({ node: argument });
		return template.map(
			(node) => node.text,
			() => "",
		);
	}

	/** Responsibilities: _static member name resolution_. **/
	private static_member_name(member: StoredAliasMemberExpression): string {
		if (this._expressions.shape.is_property_access(member.expression)) {
			return member.expression.name.text;
		}
		return this.element_member_name(member);
	}

	/** Responsibilities: _variable alias declaration match_. **/
	private variable_alias(variable_candidate: ts.Node, variable_alias_names: StoredAliasNames): boolean {
		if (!this._declarations.members.is_variable_declaration(variable_candidate)) {
			return false;
		}
		if (!this._expressions.shape.is_identifier(variable_candidate.name)) {
			return false;
		}
		const expression_name_matches = variable_candidate.name.text === variable_alias_names.expression_name;
		const has_initializer = variable_candidate.initializer !== undefined;
		if (!expression_name_matches || !has_initializer) {
			return false;
		}
		return (
			this.static_member_name({ expression: variable_candidate.initializer }) === variable_alias_names.property_name
		);
	}

	/** Responsibilities: _source tree alias lookup_. **/
	private alias_declaration(candidate_node: ts.Node, declaration_alias_names: StoredAliasNames): boolean {
		if (this.variable_alias(candidate_node, declaration_alias_names)) {
			return true;
		}
		let found = false;
		this._traversal.for_each_child(candidate_node, (child) => {
			if (!found && this.alias_declaration(child, declaration_alias_names)) {
				found = true;
			}
		});
		return found;
	}

	/** Responsibilities: _alias result cache update_. **/
	private cache_alias(owner_file: ts.SourceFile, lookup_key: string, result: boolean): void {
		const cache = this.alias_cache(result);
		let names = cache.get(owner_file);
		if (names === undefined) {
			names = new Set();
			cache.set(owner_file, names);
		}
		names.add(lookup_key);
	}

	/** Responsibilities: _alias cache choice_. **/
	private alias_cache(result: boolean): SourceAliasLookupCache {
		if (result) {
			return this._present_aliases;
		}
		return this._absent_aliases;
	}

	/** Responsibilities: _cached source alias lookup_. **/
	private cache_contains(cache: SourceAliasLookupCache, indexed_file: ts.SourceFile, cached_key: string): boolean {
		const names = cache.get(indexed_file);
		if (names === undefined) {
			return false;
		}
		return names.has(cached_key);
	}

	/** Responsibilities: _source alias cache lookup_. **/
	private lookup_alias(
		alias_source_file: ts.SourceFile,
		cache_key: string,
		requested_alias: StoredAliasNames,
	): boolean {
		const result = this.alias_declaration(alias_source_file, requested_alias);
		this.cache_alias(alias_source_file, cache_key, result);
		return result;
	}

	/** Responsibilities: _source alias cache initialization_. **/
	public constructor(ast_adapters: TypeScriptStoredAliasDeclarationAdapters) {
		this._present_aliases = new WeakMap();
		this._absent_aliases = new WeakMap();
		this._expressions = ast_adapters.expressions;
		this._declarations = ast_adapters.declarations;
		this._traversal = ast_adapters.traversal;
	}

	/** Responsibilities: _member alias property matching_. **/
	public member_alias_property(
		expression: ts.Expression,
		member_node: ts.Node,
		name: string,
		member_aliases: TypeScriptMemberAliasesContract,
	): boolean {
		if (member_aliases.property({ expression, node: member_node, name })) {
			return true;
		}
		if (!this._expressions.shape.is_identifier(expression)) {
			return false;
		}
		return this.source_has_alias(member_node.getSourceFile(), expression.text, name);
	}

	/** Responsibilities: _source alias lookup_. **/
	public source_has_alias(source_file: ts.SourceFile, expression_name: string, property_name: string): boolean {
		const json_adapter = new NodeRuntimeAdapter();
		const key = json_adapter.encode([expression_name, property_name]);
		if (this.cache_contains(this._present_aliases, source_file, key)) {
			return true;
		}
		if (this.cache_contains(this._absent_aliases, source_file, key)) {
			return false;
		}
		return this.lookup_alias(source_file, key, { expression_name, property_name });
	}
}
