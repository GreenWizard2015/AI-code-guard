import { READONLY_BUILTIN_TYPES, TYPESCRIPT_ARRAY_TYPE_NAME } from "src/constants";
import { TypeScriptTypeAliases } from "src/parser/typescript-aliases/type_script_type_aliases";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { TypeScriptArrayCallableDeclarationIndex } from "src/rules/typescript/syntax-rules/types/array_state/type_script_array_callable_declaration_index";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { SourceFileCallableCache, SourceFileCallableMap } from "src/source_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptTypeAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _callable declaration indexing_, _single-item array result classification_. **/
export class TypeScriptArrayCallableDeclarations {
	private readonly _cache: SourceFileCallableCache;
	private readonly _declaration_index: TypeScriptArrayCallableDeclarationIndex;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _callable_results: WeakMap<ts.FunctionLikeDeclaration, boolean>;
	private readonly _array_type_names: ReadonlySet<string>;
	private readonly _type_aliases: WeakMap<ts.SourceFile, TypeScriptTypeAliasesContract>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _array type reference classification_. **/
	private rightmost_type_name(type_reference: ts.TypeReferenceNode): ts.EntityName {
		let type_name = type_reference.typeName;
		while (true) {
			const right = this._typescript.syntax.qualified_name(type_name).visit(
				 (qualified_name) => qualified_name.right,
				 () => undefined,
			);
			if (right === undefined) {
				break;
			}
			type_name = right;
		}
		return type_name;
	}

	/** Responsibilities: _array type reference classification_. **/
	private array_type_reference(type_reference: ts.TypeReferenceNode, alias_source: ts.SourceFile): boolean {
		const type_name = this.rightmost_type_name(type_reference);
		return this._typescript.syntax.identifier(type_name).visit(
			 (identifier) => {
				if (this._array_type_names.has(identifier.text)) {
					return true;
				}
				if (identifier.text.endsWith("Array") && READONLY_BUILTIN_TYPES.has(identifier.text)) {
					return true;
				}
				return this.array_type_alias(identifier.text, alias_source);
			},
			 () => false,
		);
	}

	/** Responsibilities: _source-scoped array alias resolution_. **/
	private array_type_alias(type_name: string, source_file: ts.SourceFile): boolean {
		let aliases = this._type_aliases.get(source_file);
		if (aliases === undefined) {
			aliases = new TypeScriptTypeAliases(this._ast_adapters);
			aliases.collect(source_file);
			this._type_aliases.set(source_file, aliases);
		}
		const resolved = aliases.resolve(type_name);
		return this.array_type_text(resolved, aliases, new Set<string>());
	}

	/** Responsibilities: _readonly array alias resolution_. **/
	private readonly_array_type(text: string, aliases: TypeScriptTypeAliasesContract, visited: Set<string>): boolean {
		const match = /^Readonly<(.+)>$/u.exec(text);
		if (match === null) {
			return false;
		}
		const wrapped_type = match[1];
		if (wrapped_type === undefined) {
			return false;
		}
		return this.array_type_text(wrapped_type, aliases, visited);
	}

	/** Responsibilities: _nested array type resolution_. **/
	private array_type_text(text: string, aliases: TypeScriptTypeAliasesContract, visited: Set<string>): boolean {
		if (visited.has(text)) {
			return false;
		}
		visited.add(text);
		const normalized = text.replace(/^readonly\s+/u, "");
		if (normalized.endsWith("[]") || normalized.startsWith("Array<") || normalized.startsWith("ReadonlyArray<")) {
			return true;
		}
		if (this.readonly_array_type(normalized, aliases, visited)) {
			return true;
		}
		const resolved = aliases.resolve(normalized);
		return resolved !== normalized && this.array_type_text(resolved, aliases, visited);
	}

	/** Responsibilities: _return expression collection_. **/
	private returned_expressions(body: ts.Block): ts.Expression[] {
		const returns: ts.Expression[] = [];
		const visit = (node: ts.Node): void => {
			const is_return = this._typescript.statement.return_statement(node).visit(
				 (statement) => {
					if (statement.expression !== undefined) {
						returns.push(statement.expression);
					}
					return true;
				},
				 () => false,
			);
			if (is_return) {
				return;
			}
			const is_callable = this._typescript.callable_declaration.function_like(node).visit(
				 () => true,
				 () => false,
			);
			if (is_callable) {
				return;
			}
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(body);
		return returns;
	}

	/** Responsibilities: _single-item array expression classification_. **/
	private single_item_array(array_result: ts.Expression): boolean {
		const expression = this._expression_names.unwrap_transparent_expression(array_result);
		const conditional = this._typescript.expression_construction.conditional_expression(expression).visit(
			 (conditional_expression) =>
				this.single_item_array(conditional_expression.whenTrue) && this.single_item_array(conditional_expression.whenFalse),
			 () => undefined,
		);
		if (conditional !== undefined) {
			return conditional;
		}
		return this._typescript.expression_construction.array_literal_expression(expression).visit(
			 (array) => array.elements.length <= 1,
			 () => false,
		);
	}

	/** Responsibilities: _array return type classification_. **/
	private array_type_node(type: ts.TypeNode, alias_source: ts.SourceFile): boolean {
		if (this._type_nodes.is_array_type(type)) {
			return true;
		}
		const readonly_array = this._typescript.declaration_structure.type_operator_node(type).visit(
			 (operator) =>
				operator.operator === ts.SyntaxKind.ReadonlyKeyword && this._type_nodes.is_array_type(operator.type),
			 () => undefined,
		);
		if (readonly_array !== undefined) {
			return readonly_array;
		}
		if (!this._type_nodes.is_type_reference(type)) {
			return false;
		}
		return this.array_type_reference(type, alias_source);
	}

	/** Responsibilities: _single-item callable return classification_. **/
	private returns_single_item(returning_callable: ts.FunctionLikeDeclaration): boolean {
		const body = returning_callable.body;
		if (body === undefined) {
			return false;
		}
		return this._typescript.statement.block(body).visit(
			 (block) => {
				const returns = this.returned_expressions(block);
				return returns.length > 0 && returns.every((expression) => this.single_item_array(expression));
			},
			 () =>
				this._typescript.expression_construction.expression(body).visit(
					 (expression) => this.single_item_array(expression),
					 () => false,
				),
		);
	}

	/** Responsibilities: _callable declaration cache initialization_. **/
	public constructor(expression_names: ExpressionNamesContract, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._cache = new WeakMap<ts.SourceFile, SourceFileCallableMap>();
		this._declaration_index = new TypeScriptArrayCallableDeclarationIndex(ast_adapters.typescript);
		this._expression_names = expression_names;
		this._callable_results = new WeakMap<ts.FunctionLikeDeclaration, boolean>();
		this._array_type_names = new Set([TYPESCRIPT_ARRAY_TYPE_NAME]);
		this._type_aliases = new WeakMap<ts.SourceFile, TypeScriptTypeAliasesContract>();
		this._typescript = ast_adapters.typescript;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._ast_adapters = ast_adapters;
	}

	/** Responsibilities: _callable declaration collection_. **/
	public collect_index(source_file: ts.SourceFile): ReadonlyMap<string, readonly ts.FunctionLikeDeclaration[]> {
		const cached = this._cache.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const declarations_by_name = new Map<string, ts.FunctionLikeDeclaration[]>();
		this._declaration_index.append_node(source_file, declarations_by_name);
		this._cache.set(source_file, declarations_by_name);
		return declarations_by_name;
	}

	/** Responsibilities: _cached single-item callable classification_. **/
	public single_item_callable(array_callable: ts.FunctionLikeDeclaration): boolean {
		const cached = this._callable_results.get(array_callable);
		if (cached !== undefined) {
			return cached;
		}
		const return_type = array_callable.type;
		if (return_type === undefined || !this.array_type_node(return_type, array_callable.getSourceFile())) {
			this._callable_results.set(array_callable, false);
			return false;
		}
		const result = this.returns_single_item(array_callable);
		this._callable_results.set(array_callable, result);
		return result;
	}
}
