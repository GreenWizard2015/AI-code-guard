import { CallableNamingRules } from "src/analysis/callable_metrics/callable_naming_rules";
import { AnyTypes } from "src/any_types";
import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { LintFileName } from "src/core/context/lint_file_name";
import type { RuleContextContract } from "src/linting/types";
import { TypeScriptTypeAliases } from "src/parser/typescript-aliases/type_script_type_aliases";
import type { ViolationContract } from "src/reporting_protocols";
import type { AnyTypesContract, CallableNamingRulesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptModuleCallableDeclarationAdapterProtocol,
	TypeScriptModuleDeclarationStructureAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type { AstClassNode } from "src/types";
import type { AstCallableNode } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type { TypeScriptTypeAliasesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _callable naming rules_, _generic type rules_. **/
export class TypeScriptCallableRules implements ASTSourceRuleContract {
	private readonly _aliases: WeakMap<ts.SourceFile, TypeScriptTypeAliasesContract>;
	private readonly _any_types: WeakMap<ts.SourceFile, AnyTypesContract>;
	private readonly _naming: WeakMap<ts.SourceFile, CallableNamingRulesContract>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _class_declarations: TypeScriptModuleDeclarationStructureAdapterProtocol;
	private readonly _callable_declarations: TypeScriptModuleCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptModuleMemberDeclarationAdapterProtocol;

	/** Responsibilities: _source class summary resolution_. **/
	private append_class_summary(class_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = class_request;
		const {
			source: { source_file, normalized_ast },
		} = context.state();
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		const name = this._class_declarations.class_like(node).visit(
			(class_declaration) => {
				const declaration_name = class_declaration.name;
				if (declaration_name === undefined) {
					return "";
				}
				return declaration_name.text;
			},
			() =>
				this._callable_declarations.interface_declaration(node).visit(
					(interface_declaration) => interface_declaration.name.text,
					() => "",
				),
		);
		this.append_class_candidate(line, name, normalized_ast.source.classes, context);
	}

	/** Responsibilities: _matching class diagnostic dispatch_. **/
	private append_class_candidate(
		class_start_line: number,
		class_name: string,
		class_summaries: readonly AstClassNode[],
		class_context: RuleContextContract,
	): void {
		for (const candidate of class_summaries) {
			if (candidate.identity.start !== class_start_line) {
				continue;
			}
			if (class_name.length > 0 && candidate.identity.name !== class_name) {
				continue;
			}
			this.append_class(class_context, candidate);
			return;
		}
	}

	/** Responsibilities: _source callable summary resolution_. **/
	private append_function_summary(function_request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = function_request;
		const {
			source: { source_file, normalized_ast },
		} = context.state();
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		const name = this._callable_declarations.function_declaration(node).visit(
			(function_declaration) => {
				const declaration_name = function_declaration.name;
				if (declaration_name === undefined) {
					return "";
				}
				return declaration_name.text;
			},
			() =>
				this._member_declarations.variable_declaration(node).visit(
					(variable_declaration) => variable_declaration.name.getText(source_file),
					() => "",
				),
		);
		this.append_function_candidate(line, name, normalized_ast.source.functions, context);
	}

	/** Responsibilities: _matching callable diagnostic dispatch_. **/
	private append_function_candidate(
		callable_start_line: number,
		callable_name: string,
		callable_summaries: readonly AstCallableNode[],
		callable_context: RuleContextContract,
	): void {
		const callable = callable_summaries.find(
			(item) => item.identity.start === callable_start_line && item.identity.name === callable_name,
		);
		if (callable === undefined) {
			return;
		}
		this.append_callable(callable_context, callable);
	}

	/** Responsibilities: _source type alias resolution_. **/
	private type_aliases(alias_source: ts.SourceFile, context: RuleContextContract): TypeScriptTypeAliasesContract {
		const cached = this._aliases.get(alias_source);
		if (cached !== undefined) {
			return cached;
		}
		const aliases = new TypeScriptTypeAliases(this._ast_adapters);
		aliases.collect_indexed(context.state().analysis.traversal.declaration_lists().type_aliases);
		this._aliases.set(alias_source, aliases);
		return aliases;
	}

	/** Responsibilities: _source any-type rule resolution_. **/
	private any_types(diagnostics_source: ts.SourceFile, context: RuleContextContract): AnyTypesContract {
		const cached = this._any_types.get(diagnostics_source);
		if (cached !== undefined) {
			return cached;
		}
		const rules = new AnyTypes(this.type_aliases(diagnostics_source, context), context.state().analysis.stage_timer);
		this._any_types.set(diagnostics_source, rules);
		return rules;
	}

	/** Responsibilities: _source callable naming resolution_. **/
	private callable_naming(naming_source: ts.SourceFile, file: string): CallableNamingRulesContract {
		const cached = this._naming.get(naming_source);
		if (cached !== undefined) {
			return cached;
		}
		const naming = new CallableNamingRules(new LintFileName(file));
		this._naming.set(naming_source, naming);
		return naming;
	}

	/** Responsibilities: _callable diagnostic collection_. **/
	private append_callable(callable_context: RuleContextContract, callable: AstCallableNode): void {
		const {
			source: { file, source_file },
		} = callable_context.state();
		const violations: ViolationContract[] = [];
		const naming = this.callable_naming(source_file, file);
		naming.append(violations, [callable]);
		naming.append_flag_parameters(violations, [callable]);
		this.any_types(source_file, callable_context).append_any_info({
			violations,
			file,
			functions: [callable],
			methods: [],
			classes: [],
		});
		for (const violation of violations) {
			callable_context.append_violation(violation);
		}
	}

	/** Responsibilities: _class member diagnostics_. **/
	private append_class(class_context: RuleContextContract, declaration: AstClassNode): void {
		const {
			source: { file, source_file },
		} = class_context.state();
		const violations: ViolationContract[] = [];
		const naming = this.callable_naming(source_file, file);
		for (const method of declaration.structure.methods) {
			naming.append(violations, [method]);
			naming.append_flag_parameters(violations, [method]);
		}
		this.any_types(source_file, class_context).append_any_info({
			violations,
			file,
			functions: [],
			methods: declaration.structure.methods,
			classes: [declaration],
		});
		for (const violation of violations) {
			class_context.append_violation(violation);
		}
	}

	/** Responsibilities: _class declaration candidate recognition_. **/
	private class_declaration(node: ts.Node): boolean {
		return this._class_declarations.class_like(node).visit(
			() => true,
			() =>
				this._callable_declarations.interface_declaration(node).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _function declaration candidate recognition_. **/
	private function_declaration(node: ts.Node): boolean {
		return this._callable_declarations.function_declaration(node).visit(
			() => true,
			() =>
				this._member_declarations.variable_declaration(node).visit(
					() => true,
					() => false,
				),
		);
	}

	/** Responsibilities: _callable verifier initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._ast_adapters = ast_adapters;
		this._aliases = new WeakMap();
		this._any_types = new WeakMap();
		this._naming = new WeakMap();
		this._class_declarations = ast_adapters.typescript.declaration_structure;
		this._callable_declarations = ast_adapters.typescript.callable_declaration;
		this._member_declarations = ast_adapters.typescript.member_declaration;
	}

	/** Responsibilities: _callable diagnostic activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _callable AST node dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node } = request;
		if (this.class_declaration(node)) {
			this.append_class_summary(request);
			return;
		}
		if (this.function_declaration(node)) {
			this.append_function_summary(request);
		}
	}
}
