import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryArraySourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryArrayBindingTraversal } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_binding_traversal";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleDeclarationStructureAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptFactoryArrayAliasContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _array factory alias identity_, _inline factory lookup_. **/
export class TypeScriptFactoryArrayAlias implements TypeScriptFactoryArrayAliasContract {
	private readonly _name: string;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _sources: TypeScriptFactoryArraySourcesContract;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _declaration_structure: TypeScriptModuleDeclarationStructureAdapterProtocol;

	/** Responsibilities: _array factory alias ownership_. **/
	public constructor(
		name: string,
		expression_names: ExpressionNamesContract,
		sources: TypeScriptFactoryArraySourcesContract,
		object_sources: FactoryObjectSourcesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._name = name;
		this._expression_names = expression_names;
		this._sources = sources;
		this._object_sources = object_sources;
		this._ast_adapters = ast_adapters;
		this._declaration_structure = ast_adapters.typescript.declaration_structure;
	}

	/** Responsibilities: _inline array factory lookup_. **/
	public expressions(declaration: ts.VariableDeclaration): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		return this._declaration_structure
			.array_binding_pattern(declaration.name)
			.visit<ReadonlyMap<string, ts.FunctionLikeDeclarationBase>>(
				(binding) => {
					const binding_data = this._sources.binding_data(declaration);
					const traversal = new TypeScriptFactoryArrayBindingTraversal(
						this._name,
						this._expression_names,
						this._sources,
						this._object_sources,
						this._ast_adapters,
					);
					return traversal.binding_expressions(binding, binding_data.values);
				},
				() => new Map(),
			);
	}

	/** Responsibilities: _nested array factory lookup_. **/
	public nested_expressions(
		binding: ts.ArrayBindingPattern,
		initializer: ts.Expression,
	): ReadonlyMap<string, ts.FunctionLikeDeclarationBase> {
		const traversal = new TypeScriptFactoryArrayBindingTraversal(
			this._name,
			this._expression_names,
			this._sources,
			this._object_sources,
			this._ast_adapters,
		);
		return traversal.nested_expressions(binding, initializer);
	}

	/** Responsibilities: _array factory source identity_. **/
	public source(declaration: ts.VariableDeclaration): string {
		return this._declaration_structure.array_binding_pattern(declaration.name).visit(
			(binding) => {
				const binding_data = this._sources.binding_data(declaration);
				return this._sources.binding_source(binding, binding_data.values, this._name);
			},
			() => "",
		);
	}
}
