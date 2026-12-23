import { BUILTIN_CONSTRUCTORS } from "src/constants";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassAliasesContract,
	TypeScriptFactoryAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _factory instance lookup_, _class instance classification_. **/
export class TypeScriptFactoryInstances {
	private readonly _source_file: ts.SourceFile;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _class_aliases: TypeScriptClassAliasesContract;
	private readonly _factory_aliases: TypeScriptFactoryAliasesContract;
	private readonly _visited: Set<string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _factory body result_. **/
	private factory_body_result(body: ts.ConciseBody): boolean {
		return this._typescript.statement.block(body).visit(
			(block) => this.scans_class_instance(block),
			() => this.instance_result(body),
		);
	}

	/** Responsibilities: _factory callable body result_. **/
	private factory_body(expression: ts.Node): boolean {
		return this._typescript.expression_construction.arrow_function(expression).visit(
			(arrow_function) => this.factory_body_result(arrow_function.body),
			() =>
				this._typescript.callable_declaration.function_expression(expression).visit(
					(function_expression) => this.factory_body_result(function_expression.body),
					() => false,
				),
		);
	}

	/** Responsibilities: _factory declaration lookup_. **/
	private function_declarations(declaration_name: string): ts.FunctionDeclaration[] {
		const declarations: ts.FunctionDeclaration[] = [];
		const visit = (node: ts.Node): void => {
			this._typescript.callable_declaration.function_declaration(node).visit(
				(declaration) => {
					const name = declaration.name;
					if (name !== undefined && name.text === declaration_name) {
						declarations.push(declaration);
					}
				},
				() => undefined,
			);
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
		return declarations;
	}

	/** Responsibilities: _recursive factory chain result_. **/
	private chained_result(alias_name: string): boolean {
		for (const source of this._factory_aliases.sources(alias_name)) {
			if (this.returns_class_instance(source)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _factory declaration lookup_, _factory alias traversal_. **/
	private declared_result(factory_name: string): boolean {
		for (const declaration of this.function_declarations(factory_name)) {
			if (declaration.body === undefined) {
				continue;
			}
			if (this.scans_class_instance(declaration.body)) {
				return true;
			}
		}
		for (const body of this._factory_aliases.inline_bodies(factory_name)) {
			if (this.factory_body(body)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _class instance factory resolution_. **/
	private returns_class_instance(factory_name: string): boolean {
		if (this._visited.has(factory_name)) {
			return false;
		}
		this._visited.add(factory_name);
		if (!this._factory_aliases.names().has(factory_name)) {
			return false;
		}
		if (this.declared_result(factory_name)) {
			return true;
		}
		return this.chained_result(factory_name);
	}

	/** Responsibilities: _factory body instance scan_. **/
	private scans_class_instance(body: ts.Block): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found) {
				return;
			}
			if (this.instance_result(node)) {
				found = true;
				return;
			}
			this._typescript.traversal.for_each_child(node, visit);
		};
		this._typescript.traversal.for_each_child(body, visit);
		return found;
	}

	/** Responsibilities: _class instance expression identification_. **/
	private new_instance_result(expression: ts.NewExpression): boolean {
		const constructor_expression = this._expression_names.unwrap_transparent_expression(expression.expression);
		return this._typescript.declaration_structure.class_expression(constructor_expression).visit(
			() => true,
			() =>
				this._typescript.syntax.identifier(constructor_expression).visit(
					(identifier) => {
						if (BUILTIN_CONSTRUCTORS.has(identifier.text)) {
							return false;
						}
						return this._class_aliases.name(identifier.text);
					},
					() => false,
				),
		);
	}

	/** Responsibilities: _factory invocation result_. **/
	private factory_call_result(expression: ts.Expression): boolean {
		return this._typescript.syntax.identifier(expression).visit(
			(identifier) => this.returns_class_instance(identifier.text),
			() => false,
		);
	}

	/** Responsibilities: _class instance expression identification_. **/
	private instance_result(node: ts.Node): boolean {
		return this._typescript.expression_construction.new_expression(node).visit(
			(new_expression) => this.new_instance_result(new_expression),
			() =>
				this._typescript.expression_construction.call_expression(node).visit(
					(call_expression) => this.factory_call_result(call_expression.expression),
					() => false,
				),
		);
	}

	/** Responsibilities: _factory instance lookup setup_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		class_aliases: TypeScriptClassAliasesContract,
		factory_aliases: TypeScriptFactoryAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._source_file = source_file;
		this._expression_names = expression_names;
		this._class_aliases = class_aliases;
		this._factory_aliases = factory_aliases;
		this._typescript = typescript;
		this._visited = new Set<string>();
	}

	/** Responsibilities: _factory lookup state reset_. **/
	public reset(): void {
		this._visited.clear();
	}

	/** Responsibilities: _local factory result_. **/
	public local_factory(initializer: ts.Expression): boolean {
		return this._typescript.expression_construction.call_expression(initializer).visit(
			(call) =>
				this._typescript.syntax.identifier(call.expression).visit(
					(identifier) => {
						this.reset();
						return this.returns_class_instance(identifier.text);
					},
					() => {
						for (const body of this._factory_aliases.property_bodies(call.expression)) {
							if (this.factory_body(body)) {
								return true;
							}
						}
						return this.factory_body(call.expression);
					},
				),
			() => false,
		);
	}
}
