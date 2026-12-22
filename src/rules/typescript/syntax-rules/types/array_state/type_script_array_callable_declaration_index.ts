import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _callable traversal_, _declaration name insertion_. **/
export class TypeScriptArrayCallableDeclarationIndex {
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _class method declaration indexing_. **/
	private append_class_methods(
		class_declaration: ts.ClassLikeDeclaration,
		method_groups: Map<string, ts.FunctionLikeDeclaration[]>,
	): void {
		for (const member of class_declaration.members) {
			this._typescript.callable_declaration.method_declaration(member).visit(
				 (method) => {
					if (method.name !== undefined) {
						this.append_named(method.name.getText(), method, method_groups);
					}
				},
				 () => undefined,
			);
		}
	}

	/** Responsibilities: _variable callable declaration indexing_. **/
	private append_variable_callable(
		declaration: ts.VariableDeclaration,
		variable_groups: Map<string, ts.FunctionLikeDeclaration[]>,
	): void {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return;
		}
		this._typescript.syntax.identifier(declaration.name).visit(
			 (name) => {
				this._typescript.expression_construction.arrow_function(initializer).visit(
					 (arrow) => this.append_named(name.text, arrow, variable_groups),
					 () =>
						this._typescript.callable_declaration.function_expression(initializer).visit(
							 (function_expression) =>
								this.append_named(name.text, function_expression, variable_groups),
							 () => undefined,
						),
				);
			},
			 () => undefined,
		);
	}

	/** Responsibilities: _callable index initialization_. **/
	public constructor(typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
	}

	/** Responsibilities: _named callable insertion_. **/
	public append_named(
		name: string,
		declaration: ts.FunctionLikeDeclaration,
		declaration_groups: Map<string, ts.FunctionLikeDeclaration[]>,
	): void {
		let named = declaration_groups.get(name);
		if (named === undefined) {
			named = [];
			declaration_groups.set(name, named);
		}
		named.push(declaration);
	}

	/** Responsibilities: _callable declaration traversal_. **/
	public append_node(node: ts.Node, callable_groups: Map<string, ts.FunctionLikeDeclaration[]>): void {
		this._typescript.callable_declaration.function_declaration(node).visit(
			 (declaration) => {
				if (declaration.name !== undefined) {
					this.append_named(declaration.name.text, declaration, callable_groups);
				}
			},
			 () => undefined,
		);
		this._typescript.declaration_structure.class_like(node).visit(
			 (declaration) => this.append_class_methods(declaration, callable_groups),
			 () => undefined,
		);
		this._typescript.member_declaration.variable_declaration(node).visit(
			 (declaration) => this.append_variable_callable(declaration, callable_groups),
			 () => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.append_node(child, callable_groups));
	}
}
