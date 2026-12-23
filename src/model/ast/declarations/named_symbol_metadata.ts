import { MODULE_CONSTANT_KIND, MODULE_VARIABLE_KIND, PROTECTED_VISIBILITY } from "src/constants";
import type { NamedSymbolDefinition, NamedSymbolMetadataContract } from "src/model/ast/declarations/types";
import type { ModuleSymbolFlags } from "src/parser/types";
import type { NamedSymbol, NamedSymbolKind } from "src/types";
import type { AstVisibility } from "src/types";
import ts from "typescript";

/** Responsibilities: _named symbol metadata_, _declaration visibility_. **/
export class NamedSymbolMetadata implements NamedSymbolMetadataContract {
	private readonly _source_file: ts.SourceFile;

	/** Responsibilities: _named symbol metadata setup_. **/
	public constructor(source_file: ts.SourceFile) {
		this._source_file = source_file;
	}

	/** Responsibilities: _module symbol flags_. **/
	public module_flags(kind: NamedSymbolKind, module_scope: boolean): ModuleSymbolFlags {
		if (!module_scope) {
			return { is_module_constant: false, is_module_variable: false };
		}
		if (kind === MODULE_CONSTANT_KIND) {
			return { is_module_constant: true, is_module_variable: false };
		}
		if (kind === MODULE_VARIABLE_KIND) {
			return { is_module_constant: false, is_module_variable: true };
		}
		return { is_module_constant: false, is_module_variable: false };
	}

	/** Responsibilities: _declaration visibility_. **/
	public declaration_visibility(declaration: ts.MethodDeclaration): AstVisibility {
		if (declaration.name.kind === ts.SyntaxKind.PrivateIdentifier) {
			return "private";
		}
		const modifiers = declaration.modifiers;
		if (modifiers !== undefined) {
			if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.PrivateKeyword)) {
				return "private";
			}
		}
		if (modifiers !== undefined) {
			if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ProtectedKeyword)) {
				return PROTECTED_VISIBILITY;
			}
		}
		return "public";
	}

	/** Responsibilities: _named symbol metadata_. **/
	public symbol(definition: NamedSymbolDefinition): NamedSymbol {
		const line = this._source_file.getLineAndCharacterOfPosition(
			definition.declaration.getStart(this._source_file),
		).line;
		return {
			name: definition.name,
			line,
			kind: definition.kind,
			is_module_constant: definition.options.is_module_constant,
			is_module_variable: definition.options.is_module_variable,
			visibility: definition.options.visibility,
			is_module_function: definition.options.is_module_function,
		};
	}
}
