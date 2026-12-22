import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { GET_BUILTIN_MODULE_NAME } from "src/constants";
import type { RuleContextContract } from "src/linting/types";
import { IMPORT_RULE_IDS } from "src/rules/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { ImportLineIndex } from "src/typescript_analysis_types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _import node diagnostics_, _import issue dispatch_. **/
export class TypeScriptImportRules implements ASTSourceRuleContract {
	private readonly _reported_lines: ImportLineIndex;
	private readonly _activation_markers: readonly string[];
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _import diagnostic line deduplication_. **/
	private first_report(context: RuleContextContract, line: number): boolean {
		let reported_lines = this._reported_lines.get(context);
		if (reported_lines === undefined) {
			reported_lines = new Set();
			this._reported_lines.set(context, reported_lines);
		}
		if (reported_lines.has(line)) {
			return false;
		}
		reported_lines.add(line);
		return true;
	}

	/** Responsibilities: _import syntax node classification_. **/
	private import_node(node: ts.Node): boolean {
		switch (node.kind) {
			case ts.SyntaxKind.ImportDeclaration:
			case ts.SyntaxKind.ImportEqualsDeclaration:
			case ts.SyntaxKind.CallExpression:
			case ts.SyntaxKind.ImportType:
				return true;
			default:
				return false;
		}
	}

	/** Responsibilities: _line import issue diagnostics_. **/
	private append_import_issues(node: ts.Node, context: RuleContextContract, line: number): void {
		const normalized_source = context.state().source.normalized_ast.source;
		for (const issue of normalized_source.import_issues) {
			if (issue.line !== line || issue.kind === "sys_path_mutation") {
				continue;
			}
			const rule_id = IMPORT_RULE_IDS[issue.kind];
			context
				.state()
				.analysis.stage_timer.measure(`rule.${rule_id}.typescript`, () => context.for_node(node).append_rule(rule_id));
		}
	}

	/** Responsibilities: _loader token encoding_. **/
	private escaped_loader_token(source_code: string): boolean {
		if (!source_code.includes("\\u")) {
			return false;
		}
		const source_text_scanner = this._ast_adapters.source_inspection.source_text_scanner;
		for (const token of source_text_scanner.expression_tokens(source_code)) {
			const loader_token = token.kind === ts.SyntaxKind.Identifier || token.kind === ts.SyntaxKind.RequireKeyword;
			if (loader_token && this._activation_markers.includes(token.value)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _import issue state initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._ast_adapters = ast_adapters;
		this._reported_lines = new WeakMap();
		this._activation_markers = ["import", "require", "createRequire", GET_BUILTIN_MODULE_NAME];
	}

	/** Responsibilities: _import diagnostic activation_. **/
	public active_for(source_code: string): boolean {
		for (const marker of this._activation_markers) {
			if (source_code.includes(marker)) {
				return true;
			}
		}
		return this.escaped_loader_token(source_code);
	}

	/** Responsibilities: _import syntax node verification_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		const { node, context } = request;
		if (!this.import_node(node)) {
			return;
		}
		const source_file = context.state().source.source_file;
		const line = source_file.getLineAndCharacterOfPosition(node.getStart(source_file)).line;
		if (!this.first_report(context, line)) {
			return;
		}
		this.append_import_issues(node, context, line);
	}
}
