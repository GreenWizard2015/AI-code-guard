import { TYPE_SCRIPT_CALLABLE_BODY_KINDS } from "src/constants";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptTypeAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _unbounded type handling_, _key-space analysis_. **/
export class TypeScriptOpenTypeAnalysis {
	private readonly _callable_body_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _unbounded_type_names: ReadonlySet<string>;
	private readonly _unbounded_type_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _callable_body_cache: WeakMap<ts.Node, boolean>;
	private readonly _collected_sources: Set<ts.SourceFile>;
	private readonly _type_aliases: TypeScriptTypeAliasesContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;

	/** Responsibilities: _callable body membership_. **/
	private _callable_body(body_candidate: ts.Node): boolean {
		const cached = this._callable_body_cache.get(body_candidate);
		if (cached !== undefined) {
			return cached;
		}
		let current: ts.Node | undefined = body_candidate;
		while (current !== undefined && current.parent !== undefined) {
			const parent: ts.Node = current.parent;
			if (this._callable_body_kinds.has(parent.kind) && this._is_callable_body(parent, current)) {
				this._callable_body_cache.set(body_candidate, true);
				return true;
			}
			current = parent;
		}
		this._callable_body_cache.set(body_candidate, false);
		return false;
	}

	/** Responsibilities: _callable declaration body matching_. **/
	private _is_callable_body(declaration: ts.Node, candidate: ts.Node): boolean {
		if (!this._callable_body_kinds.has(declaration.kind)) {
			return false;
		}
		const body_state = this._callables.executable_function_like(declaration);
		if (!body_state.present()) {
			return false;
		}
		return body_state.evaluate(
			() => false,
			(callable_declaration, body) => callable_declaration === declaration && body === candidate,
		);
	}

	/** Responsibilities: _unbounded type classification_. **/
	private _unbounded_type(unbounded_node: ts.Node): boolean {
		if (!this._unbounded_type_kinds.has(unbounded_node.kind)) {
			return false;
		}
		if (unbounded_node.kind === ts.SyntaxKind.AnyKeyword || unbounded_node.kind === ts.SyntaxKind.UnknownKeyword) {
			return true;
		}
		if (unbounded_node.kind === ts.SyntaxKind.ObjectKeyword) {
			return true;
		}
		if (!this._type_nodes.is_type_reference(unbounded_node)) {
			return false;
		}
		const type_name = unbounded_node.typeName.getText();
		return this._unbounded_type_names.has(this._type_aliases.resolve(type_name));
	}

	/** Responsibilities: _key-space classification_. **/
	private _key_space(type_node: ts.TypeNode): boolean {
		if (type_node.kind === ts.SyntaxKind.StringKeyword || type_node.kind === ts.SyntaxKind.NumberKeyword) {
			return true;
		}
		if (this._type_nodes.is_union_type(type_node)) {
			return type_node.types.some((item) => this._key_space(item));
		}
		const any_key_operator = this._typescript.declaration_structure.type_operator_node(type_node).visit(
			(operator) => operator.operator === ts.SyntaxKind.KeyOfKeyword && operator.type.kind === ts.SyntaxKind.AnyKeyword,
			() => false,
		);
		if (any_key_operator) {
			return true;
		}
		if (!this._type_nodes.is_type_reference(type_node)) {
			return false;
		}
		const resolved = this._type_aliases.resolve(type_node.typeName.getText());
		return resolved === "PropertyKey" || resolved === "string" || resolved === "number";
	}

	/** Responsibilities: _key-space constraint analysis_. **/
	private _mapped_key_space(mapped_type: ts.MappedTypeNode): boolean {
		const constraint = mapped_type.typeParameter.constraint;
		if (constraint === undefined) {
			return false;
		}
		return this._key_space(constraint);
	}

	/** Responsibilities: _Record key-space classification_. **/
	private _record_key_space(record_type: ts.TypeReferenceNode): boolean {
		return this._typescript.syntax.identifier(record_type.typeName).visit(
			(identifier) => {
				if (identifier.text !== "Record") {
					return false;
				}
				for (const key_type of record_type.typeArguments ?? []) {
					return this._key_space(key_type);
				}
				return false;
			},
			() => false,
		);
	}

	/** Responsibilities: _analysis state initialization_. **/
	public constructor(aliases: TypeScriptTypeAliasesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._callable_body_kinds = new Set(TYPE_SCRIPT_CALLABLE_BODY_KINDS);
		this._unbounded_type_names = new Set(["any", "unknown", "object", "Object"]);
		this._unbounded_type_kinds = new Set([
			ts.SyntaxKind.AnyKeyword,
			ts.SyntaxKind.UnknownKeyword,
			ts.SyntaxKind.ObjectKeyword,
			ts.SyntaxKind.TypeReference,
		]);
		this._callable_body_cache = new WeakMap<ts.Node, boolean>();
		this._collected_sources = new Set<ts.SourceFile>();
		this._type_aliases = aliases;
		this._callables = ast_adapters.declarations.callables;
		this._typescript = ast_adapters.typescript;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
	}

	/** Responsibilities: _source type alias collection_. **/
	public collect(source_file: ts.SourceFile): void {
		if (this._collected_sources.has(source_file)) {
			return;
		}
		this._type_aliases.collect(source_file);
		this._collected_sources.clear();
		this._collected_sources.add(source_file);
	}

	/** Responsibilities: _unbounded type reporting_. **/
	public unbounded(report_node: ts.Node): boolean {
		if (!this._unbounded_type(report_node)) {
			return false;
		}
		const parent = report_node.parent;
		let alias_type = false;
		if (parent !== undefined) {
			alias_type = this._typescript.member_declaration.type_alias_declaration(parent).visit(
				(alias) => alias.type === report_node,
				() => false,
			);
		}
		return !this._callable_body(report_node) || alias_type;
	}

	/** Responsibilities: _index signature classification_. **/
	public index_signature(index_node: ts.Node): boolean {
		const index_signature = this._typescript.declaration_structure.index_signature_declaration(index_node).visit(
			() => true,
			() => false,
		);
		if (index_signature) {
			return true;
		}
		return this._typescript.declaration_structure.mapped_type_node(index_node).visit(
			(mapped_type) => this._mapped_key_space(mapped_type),
			() => false,
		);
	}

	/** Responsibilities: _Record signature classification_. **/
	public record_signature(record_node: ts.Node): boolean {
		if (!this._type_nodes.is_type_reference(record_node)) {
			return false;
		}
		return this._record_key_space(record_node);
	}
}
