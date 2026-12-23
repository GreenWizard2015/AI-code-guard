import { BUILTIN_CONSTRUCTORS } from "src/constants";
import { ImportedNames } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/imported_names";
import { TypeScriptClassAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_class_aliases";
import { TypeScriptFactoryAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_factory_aliases";
import { TypeScriptFactoryInstances } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/type_script_factory_instances";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { ImportedNamesContract } from "src/shared_services_protocols";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassAliasesContract,
	TypeScriptSingletonExpressionsContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

	/** Responsibilities: _constructor values_, _factory results_, _nested instance discovery_. **/
export class TypeScriptSingletonExpressions implements TypeScriptSingletonExpressionsContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _imported_names: ImportedNamesContract;
	private readonly _class_aliases: TypeScriptClassAliasesContract;
	private readonly _factory_instances: TypeScriptFactoryInstances;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _nested instance identification_. **/
	/** Responsibilities: _nested instance traversal_. **/
	private instance_in_subtree(candidate_node: ts.Node): boolean {
		const nested_callable = this._typescript.callable_declaration.function_like(candidate_node).visit(
			() => true,
			() => false,
		);
		if (nested_callable) {
			return false;
		}
		const local_instance = this._typescript.expression_construction.new_expression(candidate_node).visit(
			(new_expression) => this.local_new(new_expression),
			() => this.local_factory(candidate_node),
		);
		if (local_instance) {
			return true;
		}
		return this.contains_descendant_instance(candidate_node);
	}

	/** Responsibilities: _descendant instance search_. **/
	private contains_descendant_instance(parent_node: ts.Node): boolean {
		let found = false;
		this._typescript.traversal.for_each_child(parent_node, (child) => {
			if (!found) {
				found = this.instance_in_subtree(child);
			}
		});
		return found;
	}

	/** Responsibilities: _local factory call matching_. **/
	private local_factory(factory_node: ts.Node): boolean {
		return this._typescript.expression_construction.call_expression(factory_node).visit(
			(call_expression) => this._factory_instances.local_factory(call_expression),
			() => false,
		);
	}

	/** Responsibilities: _local constructor identification_. **/
	private local_new(initializer: ts.NewExpression): boolean {
		const expression = this._expression_names.unwrap_transparent_expression(initializer.expression);
		return this._typescript.declaration_structure.class_expression(expression).visit(
			() => true,
			() =>
				this._typescript.syntax.identifier(expression).visit(
					(identifier) => this.project_constructor(identifier.text),
					() => this._class_aliases.access(expression),
				),
		);
	}

	/** Responsibilities: _project constructor identification_. **/
	private project_constructor(name: string): boolean {
		if (BUILTIN_CONSTRUCTORS.has(name)) {
			return false;
		}
		if (this._class_aliases.names().has(name)) {
			return true;
		}
		return this._imported_names.name(name);
	}

	/** Responsibilities: _singleton expression matcher initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		local_class_names: ReadonlySet<string>,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._typescript = ast_adapters.typescript;
		this._expression_names = expression_names;
		this._imported_names = new ImportedNames(source_file, ast_adapters.module_analysis.module_bindings);
		this._class_aliases = new TypeScriptClassAliases(
			source_file,
			local_class_names,
			expression_names,
			ast_adapters.module_analysis.module_bindings,
			ast_adapters.typescript,
		);
		const factory_aliases = new TypeScriptFactoryAliases(source_file, expression_names, ast_adapters);
		this._factory_instances = new TypeScriptFactoryInstances(
			source_file,
			this._expression_names,
			this._class_aliases,
			factory_aliases,
			ast_adapters.typescript,
		);
	}

	/** Responsibilities: _singleton initializer identification_. **/
	public initializer(expression: ts.Expression): boolean {
		return this._typescript.expression_construction.new_expression(expression).visit(
			(new_expression) => {
				if (this.local_new(new_expression)) {
					return true;
				}
				return this.contains_descendant_instance(expression);
			},
			() =>
				this._typescript.expression_construction.call_expression(expression).visit(
					(call_expression) => {
						if (this._factory_instances.local_factory(call_expression)) {
							return true;
						}
						return this.contains_descendant_instance(expression);
					},
					() => this.contains_descendant_instance(expression),
				),
		);
	}

	/** Responsibilities: _variable singleton matching_. **/
	public variable(declaration: ts.VariableDeclaration): boolean {
		if (declaration.initializer === undefined) {
			return false;
		}
		return this.initializer(declaration.initializer);
	}
}
