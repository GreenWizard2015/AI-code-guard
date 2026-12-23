import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { FieldAssignment, TypeScriptClassFieldContext } from "src/model/types";
import type { ViolationContract } from "src/reporting_protocols";
import { RuleParameters } from "src/rule_parameters";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import { RuleParameterName } from "src/types";
import type { TypeScriptImportedFunctionAliasesContract } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _class-field import rules_, _imported callable resolution_. **/
export class TypeScriptClassFieldSourceAnalysis {
	private readonly _context: TypeScriptClassFieldContext;
	private readonly _imported_function_aliases: TypeScriptImportedFunctionAliasesContract;
	private readonly _member_adapter: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callable_adapter: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _expression_adapter: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _field import diagnostics_. **/
	private field_violation(member: ts.ClassElement, assignment: FieldAssignment): ViolationContract {
		const position = member.getStart(this._context.source_file);
		const line = this._context.source_file.getLineAndCharacterOfPosition(position).line + 1;
		const rule = new DiagnosticRule("class-field-import");
		return rule.parameterized_violation(
			this._context.relative_file,
			line,
			new RuleParameters(
				new Map<RuleParameterName, string>([
					[RuleParameterName.Field, assignment.field],
					[RuleParameterName.Name, assignment.name],
				]),
			),
		);
	}

	/** Responsibilities: _imported callable identity resolution_. **/
	private references_imported_function(assignment: FieldAssignment): boolean {
		const imported = this._context.imports.get(assignment.name);
		if (imported === undefined || imported.source_file === this._context.file) {
			return false;
		}
		const source_functions = this._context.functions.get(imported.source_file);
		if (source_functions === undefined) {
			return false;
		}
		return source_functions.has(imported.source_name);
	}

	/** Responsibilities: _imported function field detection_. **/
	private append_member_violation(member: ts.ClassElement, violations: ViolationContract[]): void {
		if (!this._member_adapter.is_property_declaration(member)) {
			return;
		}
		if (member.initializer === undefined) {
			return;
		}
		if (!this._expression_adapter.is_identifier(member.name)) {
			return;
		}
		if (!this._expression_adapter.is_identifier(member.initializer)) {
			return;
		}
		const assignment: FieldAssignment = { field: member.name.text, name: member.initializer.text };
		if (this.references_imported_function(assignment)) {
			violations.push(this.field_violation(member, assignment));
		}
	}

	/** Responsibilities: _class members inspection_. **/
	private append_members(members: readonly ts.ClassElement[], violations: ViolationContract[]): void {
		for (const member of members) {
			this.append_member_violation(member, violations);
		}
	}

	/** Responsibilities: _nested class field collection_. **/
	private collect_node(node: ts.Node): ViolationContract[] {
		const violations: ViolationContract[] = [];
		if (this._callable_adapter.is_class_declaration(node)) {
			this.append_members(node.members, violations);
		} else if (this._callable_adapter.is_class_expression(node)) {
			this.append_members(node.members, violations);
		}
		node.forEachChild((child) => violations.push(...this.collect_node(child)));
		return violations;
	}

	/** Responsibilities: _source analysis state initialization_. **/
	public constructor(
		context: TypeScriptClassFieldContext,
		imported_function_aliases: TypeScriptImportedFunctionAliasesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._context = context;
		this._imported_function_aliases = imported_function_aliases;
		this._member_adapter = ast_adapters.declarations.members;
		this._callable_adapter = ast_adapters.declarations.callables;
		this._expression_adapter = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _imported callable binding presence_. **/
	public imported_functions_present(): boolean {
		return this._imported_function_aliases.imported_function_names(this._context.imports).size > 0;
	}

	/** Responsibilities: _source class-field diagnostics_. **/
	public collect(): ViolationContract[] {
		if (!this.imported_functions_present()) {
			return [];
		}
		return this.collect_node(this._context.source_file);
	}
}
