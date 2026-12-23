import type { FiniteVariantFallbackOptions } from "src/rules/typescript/syntax-rules/types/finite_variants/types";
import type { FiniteVariantMembers } from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _lossy fallback classification_, _unmapped source lookup_. **/
export class FiniteVariantSwitchFallbackAnalysis {
	private readonly _node: ts.SwitchStatement;
	private readonly _source_members: FiniteVariantMembers;
	private readonly _target_members: FiniteVariantMembers;
	private readonly _source_name: string;
	private readonly _source_type: string;
	private readonly _target_name: string;
	private readonly _discriminant: string;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _tagged target classification_. **/
	private tagged_target(target_expression: ts.Expression): boolean {
		return this._typescript.expression_shape.object_literal_expression(target_expression).visit(
			(object_literal) => {
				for (const property of object_literal.properties) {
					const matches_discriminant = this._typescript.expression_shape.property_assignment(property).visit(
						(assignment) => assignment.name.getText().replaceAll(/["']/gu, "") === this._discriminant,
						() => false,
					);
					if (!matches_discriminant) {
						continue;
					}
					return this._typescript.expression_shape.property_assignment(property).visit(
						(assignment) =>
							this._typescript.syntax.string_literal(assignment.initializer).visit(
								(string_literal) => this._target_members.has(string_literal.text),
								() => false,
							),
						() => false,
					);
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _fallback return expression classification_. **/
	private target_variant(fallback_value: ts.Expression): boolean {
		if (this._discriminant.length > 0) {
			return this.tagged_target(fallback_value);
		}
		return this._typescript.syntax.string_literal(fallback_value).visit(
			(literal) => this._target_members.has(literal.text),
			() => this.target_member_access(fallback_value),
		);
	}

	/** Responsibilities: _target member access classification_. **/
	private target_member_access(member_access: ts.Expression): boolean {
		return this._typescript.expression_shape.property_access_expression(member_access).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(identifier) => identifier.text === this._target_name && this._target_members.has(property_access.name.text),
					() => false,
				),
			() => false,
		);
	}

	/** Responsibilities: _fallback target classification_. **/
	private fallback_targets_variant(node: ts.DefaultClause): boolean {
		if (node.statements.length !== 1) {
			return false;
		}
		for (const statement of node.statements) {
			return this._typescript.statement.return_statement(statement).visit(
				(return_statement) => {
					const value = return_statement.expression;
					return value !== undefined && this.target_variant(value);
				},
				() => false,
			);
		}
		return false;
	}

	/** Responsibilities: _source identity fallback classification_. **/
	private preserves_source(node: ts.DefaultClause): boolean {
		if (node.statements.length !== 1) {
			return false;
		}
		for (const statement of node.statements) {
			return this._typescript.statement.return_statement(statement).visit(
				(return_statement) => {
					const value = return_statement.expression;
					if (value === undefined) {
						return false;
					}
					return this._typescript.syntax.identifier(value).visit(
						(identifier) => identifier.text === this._source_name,
						() => false,
					);
				},
				() => false,
			);
		}
		return false;
	}

	/** Responsibilities: _switch case variant identity_. **/
	private case_member(node: ts.CaseClause): string {
		return this._typescript.syntax.string_literal(node.expression).visit(
			(literal) => literal.text,
			() =>
				this._typescript.expression_shape.property_access_expression(node.expression).visit(
					(property_access) =>
						this._typescript.syntax.identifier(property_access.expression).visit(
							(identifier) => {
								if (identifier.text === this._source_type) {
									return property_access.name.text;
								}
								return "";
							},
							() => "",
						),
					() => "",
				),
		);
	}

	/** Responsibilities: _unhandled source variant lookup_. **/
	private mapped_source_variants(): FiniteVariantMembers {
		const mapped: FiniteVariantMembers = new Set();
		for (const clause of this._node.caseBlock.clauses) {
			this._typescript.statement.case_clause(clause).visit(
				(case_clause) => {
					const member = this.case_member(case_clause);
					if (this._source_members.has(member)) {
						mapped.add(member);
					}
				},
				() => undefined,
			);
		}
		return mapped;
	}

	/** Responsibilities: _switch fallback context initialization_. **/
	public constructor(options: FiniteVariantFallbackOptions) {
		const { node, source_analysis, source_members, target_members, discriminants_by_type, typescript } = options;
		this._typescript = typescript;
		this._node = node;
		this._source_members = source_members;
		this._target_members = target_members;
		const owner = source_analysis.owner(node);
		this._source_name = source_analysis.source_name(node.expression);
		this._source_type = source_analysis.source_type(owner, this._source_name);
		this._target_name = source_analysis.target_type(owner);
		let target_discriminant = "";
		const discriminant = discriminants_by_type.get(this._target_name);
		if (discriminant !== undefined) {
			target_discriminant = discriminant;
		}
		this._discriminant = target_discriminant;
	}

	/** Responsibilities: _unhandled source variant lookup_. **/
	public contains_missing_mapping(): boolean {
		const mapped = this.mapped_source_variants();
		if (mapped.size === 0) {
			return false;
		}
		for (const member of this._source_members) {
			if (!mapped.has(member)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _lossy fallback selection_. **/
	public fallback_maps_variant(): boolean {
		for (const clause of this._node.caseBlock.clauses) {
			const fallback_matches = this._typescript.statement.default_clause(clause).visit(
				(default_clause) => {
					if (this.preserves_source(default_clause)) {
						return false;
					}
					return this.fallback_targets_variant(default_clause);
				},
				() => undefined,
			);
			if (fallback_matches !== undefined) {
				return fallback_matches;
			}
		}
		return false;
	}

	/** Responsibilities: _incomplete mapping verification_. **/
	public incomplete(): boolean {
		if (!this.fallback_maps_variant()) {
			return false;
		}
		return this.contains_missing_mapping();
	}
}
