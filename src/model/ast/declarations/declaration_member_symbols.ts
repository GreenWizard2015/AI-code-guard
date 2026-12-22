import { MODULE_VARIABLE_KIND, TYPE_FIELD_SYMBOL_KIND } from "src/constants";
import type { NamedSymbolMetadataContract } from "src/model/ast/declarations/types";
import type { NamedSymbol, NamedSymbolKind } from "src/types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { MODULE_FUNCTION_KIND } from "src/rules/constants";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _callable member symbol construction_, _property member symbol construction_. **/
export class DeclarationMemberSymbols {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _symbols: NamedSymbolMetadataContract;

	/** Responsibilities: _function symbol construction_. **/
	private function_symbols(declaration: ts.FunctionDeclaration): NamedSymbol[] {
		if (declaration.name === undefined) {
			return [];
		}
		return [
			this._symbols.symbol({
				name: declaration.name.text,
				declaration,
				kind: MODULE_FUNCTION_KIND,
				options: {
					is_module_constant: false,
					is_module_variable: false,
					visibility: "public",
					is_module_function: declaration.parent.kind === ts.SyntaxKind.SourceFile,
				},
			}),
		];
	}

	/** Responsibilities: _method symbol construction_. **/
	private method_symbols(declaration: ts.MethodDeclaration): NamedSymbol[] {
		return [
			this._symbols.symbol({
				name: declaration.name.getText(),
				declaration,
				kind: "method",
				options: {
					is_module_constant: false,
					is_module_variable: false,
					visibility: this._symbols.declaration_visibility(declaration),
					is_module_function: false,
				},
			}),
		];
	}

	/** Responsibilities: _method signature symbol construction_. **/
	private method_signature_symbols(signature: ts.MethodSignature): NamedSymbol[] {
		if (signature.parent.kind !== ts.SyntaxKind.InterfaceDeclaration) {
			return [];
		}
		return [
			this._symbols.symbol({
				name: signature.name.getText(),
				declaration: signature,
				kind: "method",
				options: {
					is_module_constant: false,
					is_module_variable: false,
					visibility: "public",
					is_module_function: false,
				},
			}),
		];
	}

	/** Responsibilities: _property symbol construction_. **/
	private property_symbols(property: ts.Node): NamedSymbol[] {
		let kind: NamedSymbolKind = "field";
		if (this._members.is_property_declaration(property)) {
			kind = "field";
		} else if (this._members.is_property_signature(property)) {
			kind = TYPE_FIELD_SYMBOL_KIND;
		} else {
			return [];
		}
		return [
			this._symbols.symbol({
				name: property.name.getText(),
				declaration: property,
				kind,
				options: {
					is_module_constant: false,
					is_module_variable: false,
					visibility: "public",
					is_module_function: false,
				},
			}),
		];
	}

	/** Responsibilities: _parameter symbol construction_. **/
	private parameter_symbols(parameter: ts.ParameterDeclaration): NamedSymbol[] {
		if (parameter.name.kind !== ts.SyntaxKind.Identifier) {
			return [];
		}
		return [
			this._symbols.symbol({
				name: parameter.name.text,
				declaration: parameter,
				kind: MODULE_VARIABLE_KIND,
				options: {
					is_module_constant: false,
					is_module_variable: false,
					visibility: "public",
					is_module_function: false,
				},
			}),
		];
	}

	/** Responsibilities: _symbol factory initialization_. **/
	public constructor(
		ast_adapters: TypeScriptAstAdapterDependencies,
		symbols: NamedSymbolMetadataContract,
	) {
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._symbols = symbols;
	}

	/** Responsibilities: _callable declaration symbols_. **/
	public callable_symbols(callable_candidate: ts.Node): NamedSymbol[] {
		if (this._callables.is_function_declaration(callable_candidate)) {
			return this.function_symbols(callable_candidate);
		}
		if (this._callables.is_method_declaration(callable_candidate)) {
			return this.method_symbols(callable_candidate);
		}
		return [];
	}

	/** Responsibilities: _member declaration symbols_. **/
	public member_symbols(member_candidate: ts.Node): NamedSymbol[] {
		if (this._members.is_method_signature(member_candidate)) {
			return this.method_signature_symbols(member_candidate);
		}
		if (this._members.is_property_declaration(member_candidate)) {
			return this.property_symbols(member_candidate);
		}
		if (this._members.is_property_signature(member_candidate)) {
			return this.property_symbols(member_candidate);
		}
		if (this._members.is_parameter(member_candidate)) {
			return this.parameter_symbols(member_candidate);
		}
		return [];
	}
}
