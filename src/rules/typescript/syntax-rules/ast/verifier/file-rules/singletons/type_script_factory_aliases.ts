import { TypeScriptFactoryAliasLookup } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_alias_lookup";
import { TypeScriptFactoryArrayAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_aliases";
import { TypeScriptFactoryObjectAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_aliases";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptFactoryAliasesContract,
	TypeScriptFactoryArrayAliasesContract,
	TypeScriptFactoryObjectAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _factory source indexing_, _callable body lookup_. **/
export class TypeScriptFactoryAliases implements TypeScriptFactoryAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _object_aliases: TypeScriptFactoryObjectAliasesContract;
	private readonly _array_aliases: TypeScriptFactoryArrayAliasesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module variable collection_. **/
	private variable_declarations(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		this.append_variable_declarations(this._source_file, declarations);
		return declarations;
	}

	/** Responsibilities: _module variable traversal_. **/
	private append_variable_declarations(node: ts.Node, declarations: ts.VariableDeclaration[]): void {
		if (this.is_scope_boundary(node)) {
			return;
		}
		const declaration = this._typescript.member_declaration.variable_declaration(node).visit(
			(value) => value,
			() => undefined,
		);
		if (declaration !== undefined) {
			declarations.push(declaration);
			return;
		}
		this._typescript.traversal.for_each_child(node, (child) => this.append_variable_declarations(child, declarations));
	}

	/** Responsibilities: _factory source traversal boundary_. **/
	private is_scope_boundary(node: ts.Node): boolean {
		const function_boundary = this._typescript.callable_declaration.function_like(node).visit(
			() => true,
			() => false,
		);
		if (function_boundary) {
			return true;
		}
		return this._typescript.declaration_structure.class_like(node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _collection direct factory names_. **/
	private append_direct_names(names: Set<string>): void {
		for (const declaration of this.variable_declarations()) {
			this._typescript.syntax.identifier(declaration.name).visit(
				(name) => {
					const lookup = new TypeScriptFactoryAliasLookup({
						name: name.text,
						expression_names: this._expression_names,
						object_aliases: this._object_aliases,
						array_aliases: this._array_aliases,
						typescript: this._typescript,
					});
					if (lookup.source(declaration) !== "") {
						names.add(name.text);
					}
				},
				() => undefined,
			);
		}
	}

	/** Responsibilities: _collection declared factory names_. **/
	private append_function_names(names: Set<string>): void {
		const visit = (node: ts.Node): void => {
			this._typescript.callable_declaration.function_declaration(node).visit(
				(declaration) => {
					if (declaration.name !== undefined) {
						names.add(declaration.name.text);
					}
				},
				() => undefined,
			);
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
	}

	/** Responsibilities: _initialization TypeScript factory aliases_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._source_file = source_file;
		this._typescript = ast_adapters.typescript;
		this._object_aliases = new TypeScriptFactoryObjectAliases(source_file, this._expression_names, ast_adapters);
		this._array_aliases = new TypeScriptFactoryArrayAliases(source_file, this._expression_names, ast_adapters);
	}

	/** Responsibilities: _collection factory alias names_. **/
	public names(): ReadonlySet<string> {
		const names = new Set<string>();
		this.append_direct_names(names);
		for (const name of this._object_aliases.names()) {
			names.add(name);
		}
		for (const name of this._array_aliases.names()) {
			names.add(name);
		}
		this.append_function_names(names);
		return names;
	}

	/** Responsibilities: _resolution factory alias sources_. **/
	public sources(name: string): readonly string[] {
		const sources: string[] = [];
		const lookup = new TypeScriptFactoryAliasLookup({
			name,
			expression_names: this._expression_names,
			object_aliases: this._object_aliases,
			array_aliases: this._array_aliases,
			typescript: this._typescript,
		});
		for (const declaration of this.variable_declarations()) {
			const source = lookup.source(declaration);
			if (source !== "") {
				sources.push(source);
			}
		}
		return sources;
	}

	/** Responsibilities: _collection inline factory bodies_. **/
	public inline_bodies(name: string): readonly ts.FunctionLikeDeclarationBase[] {
		const bodies = new Map<string, ts.FunctionLikeDeclarationBase>();
		const lookup = new TypeScriptFactoryAliasLookup({
			name,
			expression_names: this._expression_names,
			object_aliases: this._object_aliases,
			array_aliases: this._array_aliases,
			typescript: this._typescript,
		});
		for (const declaration of this.variable_declarations()) {
			lookup.append_body(declaration, bodies);
		}
		return [...bodies.values()];
	}

	/** Responsibilities: _resolution property factory bodies_. **/
	public property_bodies(expression: ts.Expression): readonly ts.FunctionLikeDeclarationBase[] {
		const bodies = this._object_aliases.property_bodies(expression);
		const unique = new Map<number, ts.FunctionLikeDeclarationBase>();
		for (const body of bodies) {
			unique.set(body.getStart(this._source_file), body);
		}
		return [...unique.values()];
	}
}
