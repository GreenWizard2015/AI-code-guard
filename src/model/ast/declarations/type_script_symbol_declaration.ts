import { MODULE_CONSTANT_KIND, MODULE_VARIABLE_KIND } from "src/constants";
import { DeclarationMemberSymbols } from "src/model/ast/declarations/declaration_member_symbols";
import { NamedSymbolMetadata } from "src/model/ast/declarations/named_symbol_metadata";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NamedSymbol, NamedSymbolKind } from "src/types";
import ts from "typescript";

/** Responsibilities: _declaration symbol collection_, _variable scope classification_. **/
export class TypeScriptSymbolDeclaration {
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _symbol_factory: NamedSymbolMetadata;
	private readonly _member_factory: DeclarationMemberSymbols;

	/** Responsibilities: _binding name collection_. **/
	private binding_names(name: ts.BindingName): ts.Identifier[] {
		if (name.kind === ts.SyntaxKind.Identifier) {
			return [name];
		}
		const names: ts.Identifier[] = [];
		for (const element of name.elements) {
			if (element.kind === ts.SyntaxKind.BindingElement) {
				names.push(...this.binding_names(element.name));
			}
		}
		return names;
	}

	/** Responsibilities: _module scope classification_. **/
	private is_module_scope(declaration: ts.VariableDeclaration): boolean {
		let current: ts.Node = declaration.parent;
		while (current.kind !== ts.SyntaxKind.SourceFile) {
			if (this.local_scope_kind(current.kind)) {
				return false;
			}
			current = current.parent;
		}
		return true;
	}

	/** Responsibilities: _local scope classification_. **/
	private local_scope_kind(kind: ts.SyntaxKind): boolean {
		if (this._function_like_kinds.has(kind)) {
			return true;
		}
		return kind === ts.SyntaxKind.ClassDeclaration || kind === ts.SyntaxKind.ClassExpression;
	}

	/** Responsibilities: _symbol declaration initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._declaration_adapters = ast_adapters.declarations;
		this._symbol_factory = new NamedSymbolMetadata(source_file);
		this._member_factory = new DeclarationMemberSymbols(ast_adapters, this._symbol_factory);
		this._function_like_kinds = new Set<ts.SyntaxKind>([
			ts.SyntaxKind.ArrowFunction,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.SetAccessor,
		]);
	}

	/** Responsibilities: _variable symbol construction_. **/
	public variable_symbols(declaration: ts.VariableDeclaration): NamedSymbol[] {
		let kind: NamedSymbolKind = MODULE_VARIABLE_KIND;
		const parent = declaration.parent;
		const is_declaration_list = parent.kind === ts.SyntaxKind.VariableDeclarationList;
		const has_const_flag = (parent.flags & ts.NodeFlags.Const) !== 0;
		if (is_declaration_list && has_const_flag) {
			kind = MODULE_CONSTANT_KIND;
		}
		const is_module_scope = this.is_module_scope(declaration);
		return this.binding_names(declaration.name).map((name) =>
			this._symbol_factory.symbol({
				name: name.text,
				declaration: name,
				kind,
				options: {
					...this._symbol_factory.module_flags(kind, is_module_scope),
					visibility: "public",
					is_module_function: false,
				},
			}),
		);
	}

	/** Responsibilities: _declaration symbol construction_. **/
	public declaration_symbols(declaration_candidate: ts.Node): NamedSymbol[] {
		const callable_symbols = this._member_factory.callable_symbols(declaration_candidate);
		if (callable_symbols.length > 0) {
			return callable_symbols;
		}
		if (this._declaration_adapters.members.is_variable_declaration(declaration_candidate)) {
			return this.variable_symbols(declaration_candidate);
		}
		return this._member_factory.member_symbols(declaration_candidate);
	}
}
