import ts from "typescript";
import type { TypeScriptAstModifierAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";

/** Responsibilities: _TypeScript modifier inspection_, _TypeScript modifier classification_. **/
export class TypeScriptAstModifierAdapter implements TypeScriptAstModifierAdapterProtocol {
	/** Responsibilities: _modifier extraction_. **/
	public modifiers(modifier_owner: ts.Node): readonly ts.Modifier[] {
		if (!ts.canHaveModifiers(modifier_owner)) {
			return [];
		}
		const modifiers = ts.getModifiers(modifier_owner);
		if (modifiers === undefined) {
			return [];
		}
		return modifiers;
	}

	/** Responsibilities: _static modifier detection_. **/
	public static_modifier_present(declaration_node: ts.Node): boolean {
		const modifiers = this.modifiers(declaration_node);
		if (modifiers.length === 0) {
			return false;
		}
		for (const modifier of modifiers) {
			if (modifier.kind === ts.SyntaxKind.StaticKeyword) {
				return true;
			}
		}
		return false;
	}
}
