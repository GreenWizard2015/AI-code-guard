import type { BindingAliasesContract, ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptCallAliasCandidate } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _call alias collection_, _alias name resolution_. **/
export class TypeScriptCallAliasIndex {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _binding_aliases: BindingAliasesContract;
	private readonly _aliases: Map<string, string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _call target name resolution_. **/
	private call_target(initializer: ts.CallExpression): string {
		return this._typescript.syntax.identifier(initializer.expression).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.expression_shape.property_access_expression(initializer.expression).visit(
					(property_access) => property_access.name.text,
					() => "",
				),
		);
	}

	/** Responsibilities: _call-created alias indexing_. **/
	private append_call_alias(call_alias_candidate: TypeScriptCallAliasCandidate): boolean {
		if (this._aliases.has(call_alias_candidate.name)) {
			return false;
		}
		return this._typescript.expression_construction.call_expression(call_alias_candidate.initializer).visit(
			(call) => {
				const target = this.call_target(call);
				if (target.length === 0) {
					return false;
				}
				this._aliases.set(call_alias_candidate.name, target);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _identifier alias indexing_. **/
	private append_identifier_alias(identifier_alias_candidate: TypeScriptCallAliasCandidate): boolean {
		if (this._aliases.has(identifier_alias_candidate.name)) {
			return false;
		}
		return this._typescript.syntax.identifier(identifier_alias_candidate.initializer).visit(
			(identifier) => {
				const alias_target = this._aliases.get(identifier.text);
				let target = identifier.text;
				if (alias_target !== undefined) {
					target = alias_target;
				}
				this._aliases.set(identifier_alias_candidate.name, target);
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _destructured alias collection_. **/
	private append_pattern_alias(node: ts.VariableDeclaration): boolean {
		const initializer = node.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(node.name).visit(
			() => false,
			() =>
				this._binding_aliases.append_binding_aliases(
					new Set<string>(),
					node.name,
					initializer,
					(expression) => this._expression_names.unwrap_transparent_expression(expression),
					(name, initializer) => this.append_candidate_alias({ aliases: this._aliases, name, initializer }),
				),
		);
	}

	/** Responsibilities: _candidate alias dispatch_. **/
	private append_candidate_alias(dispatch_candidate: TypeScriptCallAliasCandidate): boolean {
		if (this.append_call_alias(dispatch_candidate)) {
			return true;
		}
		return this.append_identifier_alias(dispatch_candidate);
	}

	/** Responsibilities: _declaration alias collection_. **/
	private append_declaration_alias(node: ts.Node): boolean {
		return this._typescript.member_declaration.variable_declaration(node).visit(
			(declaration) => {
				let changed = false;
				const initializer = declaration.initializer;
				if (initializer !== undefined) {
					changed = this._typescript.syntax.identifier(declaration.name).visit(
						(identifier) =>
							this.append_candidate_alias({
								aliases: this._aliases,
								name: identifier.text,
								initializer: this._expression_names.unwrap_transparent_expression(initializer),
							}),
						() => false,
					);
				}
				if (this.append_pattern_alias(declaration)) {
					return true;
				}
				return changed;
			},
			() => false,
		);
	}

	/** Responsibilities: _scope alias traversal_. **/
	private append_scope_aliases(scope_node: ts.Node): boolean {
		let changed = this.append_declaration_alias(scope_node);
		scope_node.forEachChild((child) => {
			if (this.append_scope_aliases(child)) {
				changed = true;
			}
		});
		return changed;
	}

	/** Responsibilities: _source alias storage initialization_. **/
	public constructor(
		expression_names: ExpressionNamesContract,
		binding_aliases: BindingAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._binding_aliases = binding_aliases;
		this._aliases = new Map<string, string>();
		this._typescript = typescript;
	}

	/** Responsibilities: _alias fixed-point collection_. **/
	public collect(source_file: ts.SourceFile): void {
		let changed = true;
		while (changed) {
			changed = this.append_scope_aliases(source_file);
		}
	}

	/** Responsibilities: _call alias names retrieval_. **/
	public names(): ReadonlyMap<string, string> {
		return this._aliases;
	}
}
