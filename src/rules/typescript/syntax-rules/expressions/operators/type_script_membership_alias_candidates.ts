import type { DynamicBindingNamesContract } from "src/shared_services_protocols";
import type { TypeScriptBindingAliasesAdapterProtocol } from "src/parser/typescript-aliases/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { MembershipAliasCandidateContract, MembershipAliasObjectValueContract } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptMembershipAliasScope } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _membership declaration aliases_, _invalid membership classification_. **/
export class TypeScriptMembershipAliasCandidates implements MembershipAliasCandidateContract {
	private readonly _binding_aliases: TypeScriptBindingAliasesAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _binding_names: DynamicBindingNamesContract;
	private readonly _object_values: MembershipAliasObjectValueContract;

	/** Responsibilities: _membership alias addition_. **/
	private add_name(names: Set<string>, name: string): boolean {
		if (names.has(name)) {
			return false;
		}
		names.add(name);
		return true;
	}

	/** Responsibilities: _direct membership alias_. **/
	private append_direct_alias(
		membership_declaration: ts.VariableDeclaration,
		membership_scope: TypeScriptMembershipAliasScope,
	): boolean {
		const initializer = membership_declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(membership_declaration.name).visit(
			(identifier) => {
				if (!this.invalid(initializer, membership_scope.source_file)) {
					return false;
				}
				return this.add_name(membership_scope.names, identifier.text);
			},
			() => false,
		);
	}

	/** Responsibilities: _chained membership alias_. **/
	private append_chained_alias(
		chained_declaration: ts.VariableDeclaration,
		chained_scope: TypeScriptMembershipAliasScope,
	): boolean {
		const initializer = chained_declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(chained_declaration.name).visit(
			(name) =>
				this._typescript.syntax.identifier(initializer).visit(
					(identifier) =>
						chained_scope.names.has(identifier.text) && this.add_name(chained_scope.names, name.text),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _destructured membership aliases_. **/
	private append_pattern_alias(
		pattern_declaration: ts.VariableDeclaration,
		pattern_scope: TypeScriptMembershipAliasScope,
	): boolean {
		const initializer = pattern_declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(pattern_declaration.name).visit(
			() => false,
			() =>
				this._binding_aliases.append_binding_aliases(
					new Set<string>(),
					pattern_declaration.name,
					initializer,
					(expression) => this._object_values.object_value(expression, pattern_scope),
					(name, binding_initializer) => {
						if (this.invalid(binding_initializer, pattern_scope.source_file)) {
							return this.add_name(pattern_scope.names, name);
						}
						return this._typescript.syntax.identifier(binding_initializer).visit(
							(identifier) =>
								pattern_scope.names.has(identifier.text) && this.add_name(pattern_scope.names, name),
							() => false,
						);
					},
				),
		);
	}

	/** Responsibilities: _membership alias initialization_. **/
	public constructor(
		binding_aliases: TypeScriptBindingAliasesAdapterProtocol,
		binding_names: DynamicBindingNamesContract,
		typescript: TypeScriptModuleAdapterDependencies,
		object_values: MembershipAliasObjectValueContract,
	) {
		this._binding_aliases = binding_aliases;
		this._binding_names = binding_names;
		this._typescript = typescript;
		this._object_values = object_values;
	}

	/** Responsibilities: _membership alias addition_. **/
	public append_alias(
		alias_declaration: ts.VariableDeclaration,
		alias_scope: TypeScriptMembershipAliasScope,
	): boolean {
		if (this.append_direct_alias(alias_declaration, alias_scope)) {
			return true;
		}
		if (this.append_chained_alias(alias_declaration, alias_scope)) {
			return true;
		}
		return this.append_pattern_alias(alias_declaration, alias_scope);
	}

	/** Responsibilities: _invalid membership collection_. **/
	public invalid(expression: ts.Expression, membership_file: ts.SourceFile): boolean {
		return this._typescript.expression_construction.binary_expression(expression).visit(
			(binary_expression) => {
				if (binary_expression.operatorToken.kind !== ts.SyntaxKind.InKeyword) {
					return false;
				}
				return !this._binding_names.collection(binary_expression.right, membership_file);
			},
			() => false,
		);
	}
}
