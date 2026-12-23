import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import { RuleParameters } from "src/rule_parameters";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { RuleParameterName } from "src/types";
import type { CallableAstScopePredicate, NestedDeclarationLines } from "src/typescript_analysis_types";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _nested class placement_, _nested type placement_. **/
export class TypeScriptFileNestedDeclarationRules implements ASTSourceRuleContract {
	private readonly _class_scope_checks: readonly CallableAstScopePredicate[];
	private readonly _type_scope_checks: readonly CallableAstScopePredicate[];
	private readonly _class_declaration_checks: readonly CallableAstScopePredicate[];
	private readonly _type_declaration_checks: readonly CallableAstScopePredicate[];
	private readonly _nested_class_rule: DiagnosticRuleContract;
	private readonly _nested_type_rule: DiagnosticRuleContract;
	private readonly _nested_lines: WeakMap<RuleContextContract, NestedDeclarationLines>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _declaration ancestor scope lookup_. **/
	private has_ancestor_scope(node: ts.Node, checks: readonly CallableAstScopePredicate[]): boolean {
		let ancestor = node.parent;
		while (ancestor !== undefined) {
			const is_source_file = this._typescript.syntax.source_file(ancestor).visit(
				() => true,
				() => false,
			);
			if (is_source_file) {
				return false;
			}
			if (checks.some((check) => check(ancestor))) {
				return true;
			}
			ancestor = ancestor.parent;
		}
		return false;
	}

	/** Responsibilities: _nested declaration diagnostics_. **/
	private append_diagnostics(context: RuleContextContract, file: string, lines: NestedDeclarationLines): void {
		const diagnostics = [
			{ rule: this._nested_class_rule, declaration_lines: lines.classes },
			{ rule: this._nested_type_rule, declaration_lines: lines.types },
		];
		for (const { rule, declaration_lines } of diagnostics) {
			const first_line = declaration_lines.at(0);
			if (first_line === undefined) {
				continue;
			}
			const parameters = new RuleParameters(
				new Map<RuleParameterName, string>([[RuleParameterName.Count, String(declaration_lines.length)]]),
			);
			context.append_violation(rule.parameterized_violation(file, first_line, parameters));
		}
	}

	/** Responsibilities: _nested declaration rule configuration_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._class_scope_checks = [
			(node) =>
				this._typescript.declaration_structure.class_like(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.function_like(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.statement.block(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_shape.object_literal_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.array_literal_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_shape.property_assignment(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.conditional_expression(node).visit(
					() => true,
					() => false,
				),
			(node) => node.kind === ts.SyntaxKind.CaseBlock,
		];
		this._type_scope_checks = [
			(node) =>
				this._typescript.callable_declaration.function_like(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.declaration_structure.class_like(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.statement.module_block(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.statement.block(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_shape.object_literal_expression(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.expression_construction.array_literal_expression(node).visit(
					() => true,
					() => false,
				),
			(node) => node.kind === ts.SyntaxKind.CaseBlock,
		];
		this._class_declaration_checks = [
			(node) =>
				this._typescript.declaration_structure.class_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.declaration_structure.class_expression(node).visit(
					() => true,
					() => false,
				),
		];
		this._type_declaration_checks = [
			(node) =>
				this._typescript.member_declaration.type_alias_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.callable_declaration.interface_declaration(node).visit(
					() => true,
					() => false,
				),
			(node) =>
				this._typescript.declaration_structure.enum_declaration(node).visit(
					() => true,
					() => false,
				),
		];
		this._nested_class_rule = new DiagnosticRule("nested-class");
		this._nested_type_rule = new DiagnosticRule("nested-type");
		this._nested_lines = new WeakMap();
	}

	/** Responsibilities: _nested declaration rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _nested declaration node collection_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { context, node } = request;
		let lines = this._nested_lines.get(context);
		if (lines === undefined) {
			lines = { classes: [], types: [] };
			this._nested_lines.set(context, lines);
		}
		const { source_file } = context.state().source;
		if (this._class_declaration_checks.some((check) => check(node))) {
			if (this.has_ancestor_scope(node, this._class_scope_checks)) {
				lines.classes.push(source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1);
			}
		}
		if (this._type_declaration_checks.some((check) => check(node))) {
			if (this.has_ancestor_scope(node, this._type_scope_checks)) {
				lines.types.push(source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1);
			}
		}
	}

	/** Responsibilities: _nested declaration reporting_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		const lines = this._nested_lines.get(context);
		this._nested_lines.delete(context);
		if (lines === undefined) {
			return;
		}
		this.append_diagnostics(context, context.state().source.file, lines);
	}
}
