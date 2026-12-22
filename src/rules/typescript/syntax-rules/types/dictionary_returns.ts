import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import { DictionaryImportIndex } from "src/rules/typescript/syntax-rules/types/dictionary_import_index";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { DictionaryTypeIndexContract, TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _dictionary return diagnostics_, _rule activation_. **/
export class DictionaryReturns implements ASTSourceRuleContract {
	private readonly _dictionary_types: DictionaryTypeIndexContract;
	private readonly _dictionary_imports: DictionaryImportIndex;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _function return type diagnostics_. **/
	private append_return(node: ts.Node, context: RuleContextContract): void {
		context.state().analysis.stage_timer.measure(`rule.${RULE_IDS.typescript_dictionary_return}`, () => {
			this._typescript.callable_declaration.function_like(node).visit(
				 (callable) => {
					if (callable.type === undefined) {
						return;
					}
					const source_file = context.state().source.source_file;
					const declarations = context.state().analysis.traversal.declaration_lists().type_aliases;
					const names = new Set(this._dictionary_types.dictionary_types(source_file, declarations));
					for (const imported_name of this._dictionary_imports.imported_dictionary_types({ source_file, context })) {
						names.add(imported_name);
					}
					if (this._dictionary_types.contains_dictionary_type(callable.type, names)) {
						context.for_node(callable).append_rule(RULE_IDS.typescript_dictionary_return);
					}
				},
				 () => undefined,
			);
		});
	}

	/** Responsibilities: _dictionary return verifier initialization_. **/
	public constructor(dictionary_types: DictionaryTypeIndexContract, typescript: TypeScriptModuleAdapterDependencies) {
		this._dictionary_types = dictionary_types;
		this._typescript = typescript;
		this._dictionary_imports = new DictionaryImportIndex(this._dictionary_types, this._typescript);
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
