import type { TypeScriptInstanceBindingNamesContract } from "src/model/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _instance declaration names_, _assignment target names_. **/
export class TypeScriptInstanceBindingNames implements TypeScriptInstanceBindingNamesContract {
	private readonly _names_by_binding: WeakMap<ts.Node, readonly string[]>;
	private readonly _assignment_targets: WeakMap<ts.Node, string>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _recursive binding pattern names_. **/
	private append_pattern_names(pattern: ts.BindingName, names: string[]): void {
		if (this._expression_shape.is_identifier(pattern)) {
			names.push(pattern.text);
			return;
		}
		for (const element of pattern.elements) {
			if (this._declaration_members.is_binding_element(element)) {
				this.append_pattern_names(element.name, names);
			}
		}
	}

	/** Responsibilities: _uncached binding declaration names_. **/
	private collect_names(binding: ts.Node): readonly string[] {
		const assignment_target = this.assignment_target(binding);
		if (assignment_target.length > 0) {
			return [assignment_target];
		}
		const variable_declaration = this._declaration_members.is_variable_declaration(binding);
		const parameter_declaration = this._declaration_members.is_parameter(binding);
		if (!variable_declaration && !parameter_declaration) {
			return [];
		}
		const names: string[] = [];
		this.append_pattern_names(binding.name, names);
		return names;
	}

	/** Responsibilities: _simple assignment target identification_. **/
	private compute_assignment_target(assignment: ts.Node): string {
		if (!this._expression_shape.is_binary_expression(assignment)) {
			return "";
		}
		if (!this._expression_shape.is_identifier(assignment.left)) {
			return "";
		}
		if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return "";
		}
		return assignment.left.text;
	}

	/** Responsibilities: _binding name cache ownership_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._names_by_binding = new WeakMap<ts.Node, readonly string[]>();
		this._assignment_targets = new WeakMap<ts.Node, string>();
		this._expression_shape = ast_adapters.expressions.shape;
		this._declaration_members = ast_adapters.declarations.members;
	}

	/** Responsibilities: _binding declaration name collection_. **/
	public names(binding: ts.Node): readonly string[] {
		const cached = this._names_by_binding.get(binding);
		if (cached !== undefined) {
			return cached;
		}
		const names = this.collect_names(binding);
		this._names_by_binding.set(binding, names);
		return names;
	}

	/** Responsibilities: _simple assignment target identification_. **/
	public assignment_target(assignment: ts.Node): string {
		if (this._assignment_targets.has(assignment)) {
			const cached = this._assignment_targets.get(assignment);
			if (cached !== undefined) {
				return cached;
			}
			return "";
		}
		const target = this.compute_assignment_target(assignment);
		this._assignment_targets.set(assignment, target);
		return target;
	}
}
