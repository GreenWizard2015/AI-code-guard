import type { AstPropertyBindingIndexContract, AstPropertySourceIndexContract } from "src/source_protocols";
import type { SourceFileDeclarationCache, SourceFileDeclarationMap } from "src/source_types";
import type { SourceFileDeclarationRegistration } from "src/model/types";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _shared source declarations_, _shared lexical bindings_. **/
export class AstPropertySourceIndexCache implements AstPropertySourceIndexContract {
	private readonly _declarations: SourceFileDeclarationCache;
	private readonly _registered: WeakSet<ts.SourceFile>;
	private readonly _property_bindings: AstPropertyBindingIndexContract;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;

	/** Responsibilities: _indexed declaration registration_. **/
	private register_indexed_declaration(
		node: ts.Node,
		registration: SourceFileDeclarationRegistration,
	): void {
		const { source, declarations } = registration;
		if (this._named_declarations.is_type_alias(node)) {
			declarations.set(`${source.fileName}\u0000${node.name.text}`, node);
			return;
		}
		if (this._named_declarations.is_interface_declaration(node)) {
			declarations.set(`${source.fileName}\u0000${node.name.text}`, node);
		}
	}

	/** Responsibilities: _source declaration registration_. **/
	private register_declarations(source: ts.SourceFile): SourceFileDeclarationMap {
		const declarations = new Map<string, ts.Declaration>();
		const registration: SourceFileDeclarationRegistration = { source, declarations };
		const visit = (node: ts.Node): void => {
			this.register_indexed_declaration(node, registration);
			this._property_bindings.register(source, node);
			node.forEachChild(visit);
		};
		visit(source);
		return declarations;
	}

	/** Responsibilities: _shared source index initialization_. **/
	public constructor(
		property_bindings: AstPropertyBindingIndexContract,
		named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol,
	) {
		this._declarations = new WeakMap<ts.SourceFile, SourceFileDeclarationMap>();
		this._registered = new WeakSet<ts.SourceFile>();
		this._property_bindings = property_bindings;
		this._named_declarations = named_declarations;
	}

	/** Responsibilities: _indexed binding type resolution_. **/
	public type(identifier: ts.Identifier, unknown_type: ts.TypeNode): ts.TypeNode {
		const source = identifier.getSourceFile();
		if (!this._registered.has(source)) {
			this.declarations_for(source);
		}
		return this._property_bindings.type(identifier, unknown_type);
	}

	/** Responsibilities: _source index reuse_. **/
	public declarations_for(source: ts.SourceFile): ReadonlyMap<string, ts.Declaration> {
		if (!this._registered.has(source)) {
			this._declarations.set(source, this.register_declarations(source));
			this._registered.add(source);
		}
		const declarations = this._declarations.get(source);
		if (declarations !== undefined) {
			return declarations;
		}
		return new Map<string, ts.Declaration>();
	}
}
