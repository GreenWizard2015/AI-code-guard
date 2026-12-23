import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { TYPESCRIPT_CACHE_OWNER } from "src/constants";
import type { RuleContextContract } from "src/linting/types";
import { Syntax } from "src/parser/analysis/syntax";
import type { ViolationContract } from "src/reporting_protocols";
import { TypeScriptDeclarations } from "src/rules/typescript/syntax-rules/ast/verifier/declaration-rules/type_script_declarations";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptNodeVerificationRequest,
	TypeScriptSourceVerificationRequest,
} from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _source syntax issues_, _declaration prefix policy_. **/
export class TypeScriptFileParseRules implements ASTSourceRuleContract {
	private readonly _declaration_candidates: WeakMap<RuleContextContract, ts.Node[]>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _declaration prefix policy_. **/
	/** Responsibilities: _declaration candidate accumulation_. **/
	private append_declaration_candidate(context: RuleContextContract, node: ts.Node): void {
		if (!this.declaration_candidate(node)) {
			return;
		}
		let candidates = this._declaration_candidates.get(context);
		if (candidates === undefined) {
			candidates = [];
			this._declaration_candidates.set(context, candidates);
		}
		candidates.push(node);
	}

	/** Responsibilities: _declaration candidate classification_. **/
	private declaration_candidate(node: ts.Node): boolean {
		const is_function = this._typescript.callable_declaration.function_declaration(node).visit(
			() => true,
			() => false,
		);
		if (is_function) {
			return true;
		}
		const is_variable_statement = this._typescript.member_declaration.variable_statement(node).visit(
			() => true,
			() => false,
		);
		if (is_variable_statement) {
			return true;
		}
		return this._typescript.module_import.import_declaration(node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _source syntax reporting_. **/
	private append_source_issues(context: RuleContextContract): void {
		const {
			source: { file, normalized_ast },
		} = context.state();
		const violations: ViolationContract[] = [];
		const syntax = new Syntax(this._ast_adapters.module_analysis.type_nodes);
		syntax.append_parse_issues(violations, file, normalized_ast.source.parse_issues, TYPESCRIPT_CACHE_OWNER);
		for (const violation of violations) {
			context.append_violation(violation);
		}
	}

	/** Responsibilities: _declaration candidate initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._declaration_candidates = new WeakMap();
	}

	/** Responsibilities: _source text eligibility_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _source syntax issues_, _declaration prefix policy_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this._typescript.syntax.source_file(request.node).visit(
			() => this.append_source_issues(request.context),
			() => this.append_declaration_candidate(request.context, request.node),
		);
	}

	/** Responsibilities: _declaration prefix verification_. **/
	public finish_source(request: TypeScriptSourceVerificationRequest): void {
		const { context } = request;
		const candidates = this._declaration_candidates.get(context);
		this._declaration_candidates.delete(context);
		if (candidates === undefined) {
			return;
		}
		const { file, source_file } = context.state().source;
		const violations: ViolationContract[] = [];
		const declaration_rules = new TypeScriptDeclarations(file, source_file, candidates, this._ast_adapters.typescript);
		declaration_rules.append(violations);
		for (const violation of violations) {
			context.append_violation(violation);
		}
	}
}
