import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { MODULE_INTERFACE_KIND } from "src/constants";
import type { RuleContextState } from "src/linting/types";
import type { RuleContextContract } from "src/linting/types";
import type { ViolationContract } from "src/reporting_protocols";
import { StructuralFieldRules } from "src/rules/classes/structural_field_rules";
import { DeclarationNames } from "src/rules/declaration_names";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NamedLine } from "src/types";
import type { AstClassNode } from "src/types";
import type { ClassLineMap, TypeScriptClassDeclarationAnalysis } from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _declaration naming diagnostics_, _contract field diagnostics_. **/
export class TypeScriptDeclarationRules implements ASTSourceRuleContract {
	private readonly _classes_by_line: WeakMap<ts.SourceFile, ClassLineMap>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _class declaration index_. **/
	private classes_by_line(source_file: ts.SourceFile, class_nodes: readonly AstClassNode[]): ClassLineMap {
		const cached = this._classes_by_line.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const classes_by_line = new Map<number, AstClassNode[]>();
		for (const item of class_nodes) {
			const classes = classes_by_line.get(item.identity.start);
			if (classes === undefined) {
				classes_by_line.set(item.identity.start, [item]);
			} else {
				classes.push(item);
			}
		}
		this._classes_by_line.set(source_file, classes_by_line);
		return classes_by_line;
	}

	/** Responsibilities: _class declaration matching_. **/
	private class_declaration(
		class_request: TypeScriptNodeVerificationRequest,
		state: RuleContextState,
		classes_by_line: ClassLineMap,
	): void {
		const { node } = class_request;
		const { source_file } = state.source;
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		const declarations = classes_by_line.get(line);
		if (declarations === undefined) {
			return;
		}
		for (const declaration of declarations) {
			if (!this.matches_declaration(node, declaration)) {
				continue;
			}
			const class_analysis: TypeScriptClassDeclarationAnalysis = { request: class_request, state, declaration };
			this.append_violations(class_request.context, this.class_violations(class_analysis));
			return;
		}
	}

	/** Responsibilities: _class declaration identity matching_. **/
	private matches_declaration(node: ts.Node, declaration: AstClassNode): boolean {
		return this._typescript.declaration_structure.class_like(node).visit(
			(class_declaration) =>
				class_declaration.name === undefined || declaration.identity.name === class_declaration.name.text,
			() =>
				this._typescript.declaration_structure.interface_declaration(node).visit(
					(interface_declaration) => declaration.identity.name === interface_declaration.name.text,
					() => false,
				),
		);
	}

	/** Responsibilities: _class declaration resolution_. **/
	private append_class_declaration(request: TypeScriptNodeVerificationRequest): void {
		const state = request.context.state();
		const { source_file, normalized_ast } = state.source;
		const classes_by_line = this.classes_by_line(source_file, normalized_ast.source.classes);
		this.class_declaration(request, state, classes_by_line);
	}

	/** Responsibilities: _class declaration diagnostics_. **/
	private class_violations(class_analysis: TypeScriptClassDeclarationAnalysis): ViolationContract[] {
		const { request, state, declaration } = class_analysis;
		const names = new DeclarationNames(state.source.file, [declaration]);
		const violations: ViolationContract[] = [];
		names.append(violations);
		this._typescript.declaration_structure.interface_declaration(request.node).visit(
			() => {
				if (!declaration.classification.type_contract) {
					return;
				}
				const reporter = new StructuralFieldRules(state.source.file, [], MODULE_INTERFACE_KIND);
				for (const field of declaration.field_analysis.fields) {
					reporter.append_field(violations, state.source.file, declaration, field, MODULE_INTERFACE_KIND);
				}
			},
			() => undefined,
		);
		return violations;
	}

	/** Responsibilities: _declaration violations_. **/
	private append_violations(violation_context: RuleContextContract, violations: readonly ViolationContract[]): void {
		for (const violation of violations) {
			violation_context.append_violation(violation);
		}
	}

	/** Responsibilities: _type alias naming_. **/
	private append_type_name(type_request: TypeScriptNodeVerificationRequest): void {
		this._typescript.member_declaration.type_alias_declaration(type_request.node).visit(
			(type_alias) => {
				const state = type_request.context.state();
				const line = state.source.source_file.getLineAndCharacterOfPosition(type_alias.getStart()).line;
				const declaration: NamedLine = { name: type_alias.name.text, line };
				const names = new DeclarationNames(state.source.file, [], [declaration]);
				const violations: ViolationContract[] = [];
				names.append(violations);
				this.append_violations(type_request.context, violations);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _declaration verifier initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._classes_by_line = new WeakMap();
		this._typescript = typescript;
	}

	/** Responsibilities: _declaration rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _declaration node dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.declaration_structure.class_declaration(request.node).visit(
			() => this.append_class_declaration(request),
			() =>
				this._typescript.declaration_structure.interface_declaration(request.node).visit(
					() => this.append_class_declaration(request),
					() => this.append_type_name(request),
				),
		);
	}
}
