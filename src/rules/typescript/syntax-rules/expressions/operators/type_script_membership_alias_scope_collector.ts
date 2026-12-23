import type {
	MembershipAliasCandidateContract,
	MembershipAliasObjectValueContract,
	MembershipAliasScopeCollectorContract,
} from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptMembershipAliasScope } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _membership declaration collection_, _membership alias resolution_, _membership alias scope collection_. **/
export class TypeScriptMembershipAliasScopeCollector implements MembershipAliasScopeCollectorContract {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _candidates: MembershipAliasCandidateContract;
	private readonly _object_values: MembershipAliasObjectValueContract;

	/** Responsibilities: _declaration collection_. **/
	private collect_declarations(node: ts.Node, declarations: ts.VariableDeclaration[], root: ts.Node): void {
		const is_nested_node = node !== root;
		const is_nested_callable = this._typescript.callable_declaration.function_like(node).visit(
			() => true,
			() => false,
		);
		if (is_nested_node && is_nested_callable) {
			return;
		}
		this._typescript.member_declaration.variable_declaration(node).visit(
			(declaration) => declarations.push(declaration),
			() => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.collect_declarations(child, declarations, root));
	}

	/** Responsibilities: _membership scope resolution_. **/
	private resolve(declarations: ts.VariableDeclaration[], resolution_file: ts.SourceFile): ReadonlySet<string> {
		const scope: TypeScriptMembershipAliasScope = {
			names: new Set<string>(),
			object_aliases: new Map<string, ts.ObjectLiteralExpression>(),
			source_file: resolution_file,
		};
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of declarations) {
				if (this._object_values.append_object_alias(declaration, scope)) {
					changed = true;
				}
				if (this._candidates.append_alias(declaration, scope)) {
					changed = true;
				}
			}
		}
		return scope.names;
	}

	/** Responsibilities: _alias collector initialization_. **/
	public constructor(
		typescript: TypeScriptModuleAdapterDependencies,
		candidates: MembershipAliasCandidateContract,
		object_values: MembershipAliasObjectValueContract,
	) {
		this._typescript = typescript;
		this._candidates = candidates;
		this._object_values = object_values;
	}

	/** Responsibilities: _scope membership aliases_. **/
	public collect_scope(lexical_scope_node: ts.Node, enclosing_file: ts.SourceFile): ReadonlySet<string> {
		const declarations: ts.VariableDeclaration[] = [];
		this.collect_declarations(lexical_scope_node, declarations, lexical_scope_node);
		return this.resolve(declarations, enclosing_file);
	}
}
