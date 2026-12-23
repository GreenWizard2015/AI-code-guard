import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { DiagnosticRule } from "src/model/diagnostic_rule";
import type { DiagnosticRuleContract } from "src/model/protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _namespace file boundaries_, _namespace declaration placement_. **/
export class TypeScriptFileNamespaceRules implements ASTSourceRuleContract {
	private readonly _namespace_rule: DiagnosticRuleContract;
	private readonly _namespaces: WeakMap<RuleContextContract, ts.ModuleDeclaration[]>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _non-namespace declaration placement_. **/
	private first_non_namespace(source_file: ts.SourceFile): ts.Node[] {
		for (const statement of source_file.statements) {
			if (!this.is_namespace_preamble(statement)) {
				return [statement];
			}
		}
		return [];
	}

	/** Responsibilities: _namespace preamble classification_. **/
	private is_namespace_preamble(statement: ts.Statement): boolean {
		const is_import = this._typescript.module_import.import_declaration(statement).visit(
			() => true,
			() => false,
		);
		if (is_import) {
			return true;
		}
		const is_import_equals = this._typescript.module_import.import_equals_declaration(statement).visit(
			() => true,
			() => false,
		);
		if (is_import_equals) {
			return true;
		}
		return this._typescript.declaration_structure.module_declaration(statement).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _namespace placement violations_. **/
	private placement_violation_nodes(
		namespaces: readonly ts.ModuleDeclaration[],
		source_file: ts.SourceFile,
	): ts.Node[] {
		if (namespaces.length <= 1) {
			return this.first_non_namespace(source_file);
		}
		const second_namespace = namespaces[1];
		if (second_namespace === undefined) {
			return [];
		}
		return [second_namespace];
	}

	/** Responsibilities: _namespace diagnostic rule setup_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._namespace_rule = new DiagnosticRule(RULE_IDS.typescript_namespace_file);
		this._namespaces = new WeakMap();
		this._typescript = typescript;
	}

	/** Responsibilities: _namespace source eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _namespace node collection_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.declaration_structure.module_declaration(request.node).visit(
			(declaration) => {
				this._typescript.syntax.identifier(declaration.name).visit(
					() => {
						let namespaces = this._namespaces.get(request.context);
						if (namespaces === undefined) {
							namespaces = [];
							this._namespaces.set(request.context, namespaces);
						}
						namespaces.push(declaration);
					},
					() => undefined,
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _namespace file policy_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		const {
			source: { file, source_file },
			analysis: { stage_timer },
		} = context.state();
		stage_timer.measure(`rule.${RULE_IDS.typescript_namespace_file}`, () => {
			stage_timer.measure("file-analysis.typescript.coding-rules.root-rules.namespace", () => {
				const namespaces = this._namespaces.get(context);
				this._namespaces.delete(context);
				if (namespaces === undefined || namespaces.length === 0) {
					return;
				}
				for (const node of this.placement_violation_nodes(namespaces, source_file)) {
					const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line + 1;
					context.append_violation(this._namespace_rule.violation(file, line));
				}
			});
		});
	}
}
