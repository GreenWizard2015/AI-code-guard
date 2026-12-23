import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptPathMapping } from "src/type_script_module_protocols";
import type ts from "typescript";

/** Responsibilities: _package import mapping collection_, _relative target expansion_. **/
export class PackageImportMappingRun {
	private readonly _collected_mappings: TypeScriptPathMapping[];
	private readonly _base_path: string;
	private readonly _conditions: ReadonlySet<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _package imports declarations_. **/
	private append_import_members(members: ts.NodeArray<ts.ObjectLiteralElementLike>): void {
		for (const member of members) {
			this._typescript.expression_shape.property_assignment(member).visit(
				(assignment) => {
					if (this.member_name(assignment) !== "imports") {
						return;
					}
					this._typescript.expression_shape.object_literal_expression(assignment.initializer).visit(
						(object) => {
							for (const import_member of object.properties) {
								this._typescript.expression_shape.property_assignment(import_member).visit(
									(import_assignment) => {
										this.append_pattern_mapping(import_assignment);
										return true;
									},
									() => false,
								);
							}
							return true;
						},
						() => false,
					);
					return true;
				},
				() => false,
			);
		}
	}

	/** Responsibilities: _package import pattern mapping_. **/
	private append_pattern_mapping(member: ts.PropertyAssignment): void {
		const pattern = this.member_name(member);
		if (!pattern.startsWith("#")) {
			return;
		}
		const targets = this.targets_for(member.initializer);
		if (targets.length > 0) {
			this._collected_mappings.push({ pattern, targets, base_path: this._base_path });
		}
	}

	/** Responsibilities: _relative package target expansion_. **/
	private targets_for(value: ts.Expression): string[] {
		const string_targets = this._typescript.syntax.string_literal(value).visit(
			(literal) => this.string_targets(literal),
			() => [],
		);
		if (string_targets.length > 0) {
			return string_targets;
		}
		const array_result = this._typescript.expression_construction.array_literal_expression(value).visit(
			(array) => ({ targets: this.array_targets(array) }),
			() => undefined,
		);
		if (array_result !== undefined) {
			return array_result.targets;
		}
		return this._typescript.expression_shape.object_literal_expression(value).visit(
			(object) => this.object_targets(object),
			() => [],
		);
	}

	/** Responsibilities: _relative string targets_. **/
	private string_targets(value: ts.StringLiteral): string[] {
		const targets: string[] = [];
		if (value.text.startsWith("./")) {
			targets.push(value.text);
		}
		return targets;
	}

	/** Responsibilities: _array target traversal_. **/
	private array_targets(value: ts.ArrayLiteralExpression): string[] {
		const targets: string[] = [];
		for (const element of value.elements) {
			targets.push(...this.targets_for(element));
		}
		return targets;
	}

	/** Responsibilities: _object target traversal_. **/
	private object_targets(value: ts.ObjectLiteralExpression): string[] {
		for (const member of value.properties) {
			const targets = this._typescript.expression_shape.property_assignment(member).visit(
				(assignment) => {
					if (this._conditions.has(this.member_name(assignment))) {
						return this.targets_for(assignment.initializer);
					}
					return undefined;
				},
				() => undefined,
			);
			if (targets !== undefined) {
				return targets;
			}
		}
		return [];
	}

	/** Responsibilities: _package object member names_. **/
	private member_name(member: ts.PropertyAssignment): string {
		return this._typescript.syntax.string_literal(member.name).visit(
			(literal) => literal.text,
			() =>
				this._typescript.syntax.identifier(member.name).visit(
					(identifier) => identifier.text,
					() => "",
				),
		);
	}

	/** Responsibilities: _mapping collection state_. **/
	public constructor(
		base_path: string,
		conditions: ReadonlySet<string>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._collected_mappings = [];
		this._base_path = base_path;
		this._conditions = conditions;
		this._typescript = typescript;
	}

	/** Responsibilities: _package import source parsing_. **/
	public append(source: ts.JsonSourceFile): void {
		for (const statement of source.statements) {
			this._typescript.expression_shape.expression_statement(statement).visit(
				(expression_statement) => {
					this._typescript.expression_shape.object_literal_expression(expression_statement.expression).visit(
						(object) => {
							this.append_import_members(object.properties);
							return true;
						},
						() => false,
					);
					return true;
				},
				() => false,
			);
		}
	}

	/** Responsibilities: _package mapping collection_. **/
	public mappings(): TypeScriptPathMapping[] {
		return [...this._collected_mappings];
	}
}
