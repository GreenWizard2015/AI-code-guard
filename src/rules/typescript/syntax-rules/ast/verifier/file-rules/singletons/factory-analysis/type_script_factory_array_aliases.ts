import type {
	FactoryObjectSourcesContract,
	TypeScriptFactoryArraySourcesContract,
} from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryObjectSources } from "src/rules/type_script_factory_object_sources";
import { TypeScriptFactoryArrayAlias } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_alias";
import { TypeScriptFactoryArraySources } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_sources";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptFactoryArrayAliasContract,
	TypeScriptFactoryArrayAliasesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _array factory alias collection_, _alias identity lookup_. **/
export class TypeScriptFactoryArrayAliases implements TypeScriptFactoryArrayAliasesContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _sources: TypeScriptFactoryArraySourcesContract;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _aliases: Map<string, TypeScriptFactoryArrayAliasContract>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _module variable collection_. **/
	private variable_declarations(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		const visit = (node: ts.Node): void => {
			const is_callable = this._typescript.callable_declaration.function_like(node).visit(() => true, () => false);
			if (is_callable) {
				return;
			}
			const is_class = this._typescript.declaration_structure.class_like(node).visit(() => true, () => false);
			if (is_class) {
				return;
			}
			const is_variable = this._typescript.member_declaration.variable_declaration(node).visit(
				(declaration) => {
					declarations.push(declaration);
					return true;
				},
				() => false,
			);
			if (is_variable) {
				return;
			}
			this._typescript.traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
		return declarations;
	}

	/** Responsibilities: _nested array alias names_. **/
	private append_binding_name(name: ts.BindingName, names: Set<string>): void {
		const is_identifier = this._typescript.syntax.identifier(name).visit(
			(identifier) => {
				names.add(identifier.text);
				return true;
			},
			() => false,
		);
		if (is_identifier) {
			return;
		}
		this._typescript.declaration_structure.array_binding_pattern(name).visit(
			(binding) => this.append_binding_elements(binding.elements, names),
			() =>
				this._typescript.declaration_structure.object_binding_pattern(name).visit(
					(binding) => this.append_binding_elements(binding.elements, names),
					() => {},
				),
		);
	}

	/** Responsibilities: _nested binding element names_. **/
	private append_binding_elements(elements: readonly ts.Node[], names: Set<string>): void {
		for (const element of elements) {
			this._typescript.declaration_structure.binding_element(element).visit(
				(binding) => this.append_binding_name(binding.name, names),
				() =>
					this._typescript.declaration_structure.array_binding_pattern(element).visit(
						(binding) => this.append_binding_name(binding, names),
						() => {},
					),
			);
		}
	}

	/** Responsibilities: _array alias collection initialization_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._source_file = source_file;
		this._expression_names = expression_names;
		this._object_sources = new TypeScriptFactoryObjectSources(source_file, expression_names, ast_adapters.typescript);
		this._sources = new TypeScriptFactoryArraySources(
			source_file,
			this._object_sources,
			this._expression_names,
			ast_adapters,
		);
		this._aliases = new Map();
	}

	/** Responsibilities: _array alias lookup_. **/
	public alias(name: string): TypeScriptFactoryArrayAliasContract {
		const cached = this._aliases.get(name);
		if (cached !== undefined) {
			return cached;
		}
		const alias = new TypeScriptFactoryArrayAlias(
			name,
			this._expression_names,
			this._sources,
			this._object_sources,
			this._ast_adapters,
		);
		this._aliases.set(name, alias);
		return alias;
	}

	/** Responsibilities: _array factory name collection_. **/
	public names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const declaration of this.variable_declarations()) {
			const binding_data = this._sources.binding_data(declaration);
			for (const element of binding_data.elements) {
				this.append_binding_name(element.name, names);
			}
		}
		return names;
	}
}
