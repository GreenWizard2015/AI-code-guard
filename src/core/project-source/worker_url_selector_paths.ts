import type { WorkerEntryPathRequest } from "src/core/project-source/types";
import type { WorkerUrlPathsContract } from "src/core/project-source/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _function selector path lookup_, _class selector path lookup_. **/
export class WorkerUrlSelectorPaths {
	private readonly _expression_paths: WorkerUrlPathsContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _selector call name lookup_. **/
	private selector_name(expression: ts.CallExpression): string {
		const identifier_name = this._typescript.syntax.identifier(expression.expression).visit(
			(identifier) => identifier.text,
			() => "",
		);
		if (identifier_name.length > 0) {
			return identifier_name;
		}
		return this._typescript.expression_shape.property_access_expression(expression.expression).visit(
			(property_access) => {
				if (property_access.expression.kind !== ts.SyntaxKind.ThisKeyword) {
					return "";
				}
				return property_access.name.text;
			},
			() => "",
		);
	}

	/** Responsibilities: _selector return expression indexing_. **/
	private append_return_paths(node: ts.Node, paths: string[]): boolean {
		return this._typescript.statement.return_statement(node).visit(
			(return_statement) => {
				if (return_statement.expression === undefined) {
					return false;
				}
				paths.push(...this._expression_paths.paths(return_statement.expression));
				return true;
			},
			() => false,
		);
	}

	/** Responsibilities: _selector body URL paths_. **/
	private selector_body_paths(body: ts.Block): readonly string[] {
		const paths: string[] = [];
		const pending: ts.Node[] = [body];
		while (pending.length > 0) {
			const node = pending.pop();
			if (node === undefined) {
				continue;
			}
			if (this.append_return_paths(node, paths)) {
				continue;
			}
			this._typescript.traversal.for_each_child(node, (child) => {
				pending.push(child);
			});
		}
		return paths;
	}

	/** Responsibilities: _method selector URL paths_. **/
	private method_body_paths(
		member: ts.MethodDeclaration,
		member_method_name: string,
		source_file: ts.SourceFile,
	): readonly string[] {
		if (member.name.getText(source_file) !== member_method_name) {
			return [];
		}
		if (member.body === undefined) {
			return [];
		}
		return this.selector_body_paths(member.body);
	}

	/** Responsibilities: _selector dependency initialization_. **/
	public constructor(
		dependencies: TypeScriptModuleAdapterDependencies,
		expression_paths: WorkerUrlPathsContract,
	) {
		this._expression_paths = expression_paths;
		this._typescript = dependencies;
	}

	/** Responsibilities: _function selector URL paths_. **/
	public function_return_paths(function_entry: WorkerEntryPathRequest, function_name: string): readonly string[] {
		const paths: string[] = [];
		for (const statement of function_entry.source_file.statements) {
			this._typescript.callable_declaration.function_declaration(statement).visit(
				(declaration) => {
					const declaration_name = declaration.name;
					if (declaration_name === undefined || declaration_name.text !== function_name) {
						return;
					}
					if (declaration.body !== undefined) {
						paths.push(...this.selector_body_paths(declaration.body));
					}
				},
				() => undefined,
			);
		}
		return paths;
	}

	/** Responsibilities: _class method lookup_. **/
	public class_selector_paths(method_entry: WorkerEntryPathRequest, selector_method_name: string): readonly string[] {
		const paths: string[] = [];
		for (const statement of method_entry.source_file.statements) {
			this._typescript.declaration_structure.class_declaration(statement).visit(
				(declaration) => {
					for (const member of declaration.members) {
						this._typescript.callable_declaration.method_declaration(member).visit(
							(method) => {
								paths.push(...this.method_body_paths(method, selector_method_name, method_entry.source_file));
							},
							() => undefined,
						);
					}
				},
				() => undefined,
			);
		}
		return paths;
	}

	/** Responsibilities: _selector-derived entry paths_. **/
	public entry_paths(request: WorkerEntryPathRequest): readonly string[] {
		return this._typescript.expression_construction.call_expression(request.expression).visit(
			(call_expression) => {
				const name = this.selector_name(call_expression);
				const function_paths = this.function_return_paths(request, name);
				const method_paths = this.class_selector_paths(request, name);
				return [...function_paths, ...method_paths];
			},
			() => [],
		);
	}
}
