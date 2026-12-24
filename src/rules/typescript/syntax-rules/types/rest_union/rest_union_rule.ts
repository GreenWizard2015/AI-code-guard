import type { RestUnionRuleContract } from "src/analysis_protocols";
import type { RuleContextContract } from "src/linting/types";
import { REST_UNION_CONTRACT } from "src/parser/internals/constants";
import type { RestUnionImportedAliasesContract } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _rest-parameter unions identification_, _contract violations addition_. **/
export class RestUnionRule implements RestUnionRuleContract {
	private readonly _rule_id: string;
	private readonly _union_kind: ts.SyntaxKind;
	private readonly _imported_aliases: RestUnionImportedAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _qualified alias decomposition_. **/
	private alias_parts(name: ts.EntityName): readonly string[] {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => [identifier.text],
			() =>
				this._typescript.syntax.qualified_name(name).visit(
					(qualified_name) => [...this.alias_parts(qualified_name.left), qualified_name.right.text],
					() => [],
				),
		);
	}

	/** Responsibilities: _enclosing namespace name parts_. **/
	private namespace_parts(type_reference: ts.Node): readonly string[] {
		const parts: string[] = [];
		let current: ts.Node | undefined = type_reference.parent;
		while (current !== undefined) {
			this._typescript.declaration_structure.module_declaration(current).visit(
				(declaration) => parts.unshift(declaration.name.getText()),
				() => undefined,
			);
			current = current.parent;
		}
		return parts;
	}

	/** Responsibilities: _nearest qualified alias lookup_. **/
	private alias_key(
		type_reference: ts.TypeReferenceNode,
		lookup_aliases: ReadonlyMap<string, ts.TypeAliasDeclaration>,
	): string {
		const parts = this.alias_parts(type_reference.typeName);
		const namespace = this.namespace_parts(type_reference);
		for (let length = namespace.length; length >= 0; length -= 1) {
			const namespace_prefix = namespace.slice(0, length);
			const qualified_parts = [...namespace_prefix, ...parts];
			const key = qualified_parts.join(".");
			if (lookup_aliases.has(key)) {
				return key;
			}
		}
		return "";
	}

	/** Responsibilities: _referenced union declaration search_. **/
	private referenced_union_alias(
		type_reference: ts.TypeReferenceNode,
		referenced_aliases: ReadonlyMap<string, ts.TypeAliasDeclaration>,
		visited_aliases: Set<string>,
	): boolean {
		const key = this.alias_key(type_reference, referenced_aliases);
		if (key.length === 0) {
			return false;
		}
		if (visited_aliases.has(key)) {
			return false;
		}
		const declaration = referenced_aliases.get(key);
		if (declaration === undefined) {
			return false;
		}
		visited_aliases.add(key);
		return this.contains_union(declaration.type, referenced_aliases, visited_aliases);
	}

	/** Responsibilities: _node subtree union search_. **/
	private contains_union(
		type_subtree: ts.Node,
		union_aliases: ReadonlyMap<string, ts.TypeAliasDeclaration>,
		traversal_path: Set<string>,
	): boolean {
		if (type_subtree.kind === this._union_kind) {
			return true;
		}
		if (
			this._typescript.type_syntax.type_reference_node(type_subtree).visit(
				(reference) => this.referenced_union_alias(reference, union_aliases, traversal_path),
				() => false,
			)
		) {
			return true;
		}
		let found = false;
		this._typescript.traversal.for_each_child(type_subtree, (child) => {
			if (!found && this.contains_union(child, union_aliases, traversal_path)) {
				found = true;
			}
		});
		return found;
	}

	/** Responsibilities: _field initialization_. **/
	public constructor(
		imported_aliases: RestUnionImportedAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._rule_id = REST_UNION_CONTRACT;
		this._union_kind = ts.SyntaxKind.UnionType;
		this._imported_aliases = imported_aliases;
		this._typescript = typescript;
	}
	/** Responsibilities: _aggregation rest-union contract violation_. **/
	public append_rule(parameter_candidate: ts.Node, rule_context: RuleContextContract): void {
		this._typescript.callable_declaration.parameter(parameter_candidate).visit(
			(parameter) => {
				if (parameter.dotDotDotToken === undefined || parameter.type === undefined) {
					return;
				}
				const aliases = this._imported_aliases.aliases_for(
					parameter.getSourceFile(),
					rule_context.state().analysis.module_resolver,
					rule_context.state().analysis.source_resolver,
				);
				if (this.contains_union(parameter.type, aliases, new Set())) {
					rule_context.for_node(parameter).append_rule(this._rule_id);
				}
			},
			() => undefined,
		);
	}
}
