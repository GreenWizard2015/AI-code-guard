import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import { DictionaryImportIndex } from "src/rules/typescript/syntax-rules/types/dictionary_import_index";
import { DictionaryTypeIndex } from "src/rules/typescript/syntax-rules/types/dictionary_type_index";
import type { RuleContextContract } from "src/types";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";

/** Responsibilities: _dictionary return diagnostics_, _rule activation_. **/
export class DictionaryReturns implements ASTSourceRuleContract {
	private readonly _dictionary_types: DictionaryTypeIndex;
	private readonly _dictionary_imports: DictionaryImportIndex;

	/** Responsibilities: _function return type diagnostics_. **/
	private append_return(node: ts.Node, context: RuleContextContract): void {
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_dictionary_return}`, () => {
			if (!ts.isFunctionLike(node) || node.type === undefined) {
				return;
			}
			const source_file = context.state().source.source_file;
			const declarations = context.state().analysis.traversal.declaration_lists().type_aliases;
			const names = new Set(this._dictionary_types.dictionary_types(source_file, declarations));
			for (const imported_name of this._dictionary_imports.imported_dictionary_types({ source_file, context })) {
				names.add(imported_name);
			}
			const dictionary_return = this._dictionary_types.contains_dictionary_type(node.type, names);
			if (dictionary_return) {
				context.for_node(node).append_rule(RULE_IDS.typescript_dictionary_return);
			}
		});
	}

	/** Responsibilities: _dictionary return verifier initialization_. **/
	public constructor() {
		this._dictionary_types = new DictionaryTypeIndex();
		this._dictionary_imports = new DictionaryImportIndex(this._dictionary_types);
	}

	/** Responsibilities: _dictionary return rule activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _dictionary return node dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		this.append_return(request.node, request.context);
	}
}
