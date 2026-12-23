import type { MembershipAliasObjectValueContract } from "src/rules/typescript/syntax-rules/expressions/operators/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptMembershipAliasScope } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _membership object alias resolution_, _object alias registration_. **/
export class TypeScriptMembershipAliasObjectValues implements MembershipAliasObjectValueContract {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object alias resolution initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
	}

	/** Responsibilities: _object alias resolution_. **/
	public object_value(expression: ts.Expression, object_scope: TypeScriptMembershipAliasScope): ts.Expression {
		const seen = new Set<string>();
		let value = expression;
		let resolved_alias = true;
		while (resolved_alias) {
			resolved_alias = this._typescript.syntax.identifier(value).visit(
				(identifier) => {
					if (seen.has(identifier.text)) {
						return false;
					}
					const object_alias = object_scope.object_aliases.get(identifier.text);
					if (object_alias === undefined) {
						return false;
					}
					seen.add(identifier.text);
					value = object_alias;
					return true;
				},
				() => false,
			);
		}
		return value;
	}

	/** Responsibilities: _object alias addition_. **/
	public append_object_alias(
		object_declaration: ts.VariableDeclaration,
		object_scope: TypeScriptMembershipAliasScope,
	): boolean {
		const initializer = object_declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(object_declaration.name).visit(
			(identifier) => {
				const value = this.object_value(initializer, object_scope);
				return this._typescript.expression_shape.object_literal_expression(value).visit(
					(object_literal) => {
						if (object_scope.object_aliases.has(identifier.text)) {
							return false;
						}
						object_scope.object_aliases.set(identifier.text, object_literal);
						return true;
					},
					() => false,
				);
			},
			() => false,
		);
	}
}
