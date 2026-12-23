import type { RuntimePatchAliasClosureContract } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _variable alias graph_, _transitive alias closure_. **/
export class RuntimePatchAliasClosure implements RuntimePatchAliasClosureContract {
	private readonly _declarations: readonly ts.VariableDeclaration[];
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _alias closure initialization_. **/
	public constructor(
		declarations: readonly ts.VariableDeclaration[],
		shape: TypeScriptAstExpressionShapeAdapterProtocol,
	) {
		this._declarations = declarations;
		this._shape = shape;
	}

	/** Responsibilities: _alias target lookup_. **/
	public aliases_by_target(): Map<string, string[]> {
		const aliases_by_target = new Map<string, string[]>();
		for (const declaration of this._declarations) {
			const initializer = declaration.initializer;
			if (!this._shape.is_identifier(declaration.name)) {
				continue;
			}
			if (initializer === undefined || !this._shape.is_identifier(initializer)) {
				continue;
			}
			const target_name = initializer.getText();
			const aliases = aliases_by_target.get(target_name) ?? [];
			aliases.push(declaration.name.text);
			aliases_by_target.set(target_name, aliases);
		}
		return aliases_by_target;
	}

	/** Responsibilities: _transitive alias collection_. **/
	public append_reachable_aliases(names: Set<string>, aliases_by_target: ReadonlyMap<string, readonly string[]>): void {
		const pending = [...names];
		while (pending.length > 0) {
			const target = pending.pop();
			if (target === undefined) {
				continue;
			}
			for (const alias of aliases_by_target.get(target) ?? []) {
				if (!names.has(alias)) {
					names.add(alias);
					pending.push(alias);
				}
			}
		}
	}
}
