import { COLLECTION_TYPE_NAMES } from "src/constants";
import { LexicalBindingScope } from "src/parser/lexical_binding_scope";
import type { DynamicBindingNamesContract } from "src/shared_services_protocols";
import type { SourceFileStringSetCache } from "src/source_types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptBindingAnalysisAdapterProtocol,
	TypeScriptModuleAdapterDependencies,
	TypeScriptTypedBindingVisitorContract,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { LexicalBindingScopeContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _dynamic string binding resolution_, _collection name indexing_. **/
export class DynamicBindingNames implements DynamicBindingNamesContract, TypeScriptTypedBindingVisitorContract<string> {
	private readonly _known_collection_names: Set<string>;
	private readonly _collection_name_cache: SourceFileStringSetCache;
	private readonly _lexical_scope_cache: WeakMap<ts.SourceFile, LexicalBindingScopeContract>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _binding_analysis: TypeScriptBindingAnalysisAdapterProtocol;

	/** Responsibilities: _lexical scope cache lookup_. **/
	private lexical_scope(node: ts.Node): LexicalBindingScopeContract {
		const source_file = node.getSourceFile();
		let scope = this._lexical_scope_cache.get(source_file);
		if (scope === undefined) {
			scope = new LexicalBindingScope(source_file, this._ast_adapters);
			this._lexical_scope_cache.set(source_file, scope);
		}
		return scope;
	}

	/** Responsibilities: _collection names declared key_. **/
	private collect_collection_names(node: ts.Node, names: Set<string>): void {
		const name = this._binding_analysis.typed_binding(node, this);
		if (name.length > 0) {
			names.add(name);
		}
		this._typescript.traversal.for_each_child(node, (child) => this.collect_collection_names(child, names));
	}

	/** Responsibilities: _collection binding resolution_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._known_collection_names = new Set(COLLECTION_TYPE_NAMES);
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._binding_analysis = ast_adapters.typescript.binding_analysis;
		this._collection_name_cache = new WeakMap<ts.SourceFile, ReadonlySet<string>>();
		this._lexical_scope_cache = new WeakMap<ts.SourceFile, LexicalBindingScopeContract>();
	}
	/** Responsibilities: _typed collection binding_. **/
	public typed(name: ts.Node, type: ts.TypeNode): string {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) =>
				this._typescript.type_syntax.type_reference_node(type).visit(
					(type_reference) =>
						this._typescript.syntax.identifier(type_reference.typeName).visit(
							(type_name) => {
								const collection_name = type_name.text;
								if (!this._known_collection_names.has(collection_name)) {
									return "";
								}
								if (this.lexical_scope(type).type_name_shadowed(type, collection_name)) {
									return "";
								}
								return identifier.text;
							},
							() => "",
						),
					() => "",
				),
			() => "",
		);
	}
	/** Responsibilities: _untyped collection binding_. **/
	public untyped(): string {
		return "";
	}

	/** Responsibilities: _public operation_. **/
	public collection_names(source_file: ts.SourceFile): ReadonlySet<string> {
		const cached_names = this._collection_name_cache.get(source_file);
		if (cached_names !== undefined) {
			return cached_names;
		}
		const names = new Set<string>();
		this.collect_collection_names(source_file, names);
		this._collection_name_cache.set(source_file, names);
		return names;
	}

	/** Responsibilities: _collection expression recognition_. **/
	public collection(expression: ts.Expression, source_file: ts.SourceFile): boolean {
		return this._typescript.expression_construction.new_expression(expression).visit(
			(new_expression) =>
				this._typescript.syntax.identifier(new_expression.expression).visit(
					(identifier) => {
						const name = identifier.text;
						if (!this._known_collection_names.has(name)) {
							return false;
						}
						return !this.lexical_scope(new_expression).value_name_shadowed(new_expression, name);
					},
					() => false,
				),
			() =>
				this._typescript.syntax.identifier(expression).visit(
					(identifier) => this.collection_names(source_file).has(identifier.text),
					() => false,
				),
		);
	}
}
