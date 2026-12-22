import type { RuleContextContract } from "src/linting/types";
import { TypeScriptProjectModuleBindings } from "src/rules/typescript/syntax-rules/types/collaborators/type_script_project_module_bindings";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	ConstructorScopeBindingsContract,
	ImportBindingQuery,
	LocalClassBindingQuery,
	NamedImportedProjectClassQuery,
	NamedProjectClassQuery,
	NamespaceImportedProjectClassQuery,
	NamespaceProjectClassQuery,
	ProjectClassBindingsContract,
	ProjectClassQuery,
	TypeScriptProjectModuleBindingsContract,
} from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type ts from "typescript";

/** Responsibilities: _project class binding index_, _source module binding cache_. **/
export class TypeScriptProjectClassBindings implements ProjectClassBindingsContract {
	private readonly _scope_bindings: ConstructorScopeBindingsContract;
	private readonly _modules_by_source: WeakMap<ts.SourceFile, TypeScriptProjectModuleBindingsContract>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _source module binding access_. **/
	private module_bindings(context: RuleContextContract): TypeScriptProjectModuleBindingsContract {
		const source_file = context.state().source.source_file;
		const cached = this._modules_by_source.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const bindings = new TypeScriptProjectModuleBindings(context, this._ast_adapters);
		this._modules_by_source.set(source_file, bindings);
		return bindings;
	}

	/** Responsibilities: _project class binding initialization_. **/
	public constructor(
		scope_bindings: ConstructorScopeBindingsContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._scope_bindings = scope_bindings;
		this._modules_by_source = new WeakMap();
		this._ast_adapters = ast_adapters;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _named project class binding_. **/
	public named_project_class(query: NamedProjectClassQuery): boolean {
		const local_binding: LocalClassBindingQuery = {
			class_name: query.class_name,
			expression: query.expression,
		};
		if (this._scope_bindings.local_class_binding(local_binding)) {
			return true;
		}
		const named_import: ImportBindingQuery = {
			name: query.class_name,
			expression: query.expression,
			is_namespace: false,
		};
		if (!this._scope_bindings.import_binding(named_import)) {
			return false;
		}
		const import_query: NamedImportedProjectClassQuery = { class_name: query.class_name };
		return this.module_bindings(query.context).named_import_class(import_query);
	}

	/** Responsibilities: _namespace project class binding_. **/
	public namespace_project_class(query: NamespaceProjectClassQuery): boolean {
		const namespace_import: ImportBindingQuery = {
			name: query.namespace_name,
			expression: query.expression,
			is_namespace: true,
		};
		if (!this._scope_bindings.import_binding(namespace_import)) {
			return false;
		}
		const import_query: NamespaceImportedProjectClassQuery = {
			namespace_name: query.namespace_name,
			class_name: query.class_name,
		};
		return this.module_bindings(query.context).namespace_import_class(import_query);
	}

	/** Responsibilities: _project class expression binding_. **/
	public project_class(query: ProjectClassQuery): boolean {
		if (this._expression_shape.is_identifier(query.expression)) {
			return this.named_project_class({
				class_name: query.expression.text,
				expression: query.expression,
				context: query.context,
			});
		}
		const expression = query.expression;
		if (!this._expression_shape.is_property_access(expression)) {
			return false;
		}
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return false;
		}
		return this.namespace_project_class({
			namespace_name: expression.expression.text,
			class_name: expression.name.text,
			expression,
			context: query.context,
		});
	}
}
