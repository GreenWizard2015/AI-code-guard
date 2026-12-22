import type { FactoryObjectSourcesContract } from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryObjectSources } from "src/rules/type_script_factory_object_sources";
import { TypeScriptFactoryArrayAliases } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_array_aliases";
import { TypeScriptFactoryObjectBinding } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_binding";
import { TypeScriptFactoryObjectProperties } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_properties";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type {
	TypeScriptFactoryArrayAliasesContract,
	TypeScriptFactoryObjectAliasesContract,
	TypeScriptFactoryObjectPropertiesContract,
} from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object factory alias indexing_, _property callable body resolution_. **/
export class TypeScriptFactoryObjectAliases implements TypeScriptFactoryObjectAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _object_source_registry: FactoryObjectSourcesContract;
	private readonly _object_sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _properties: TypeScriptFactoryObjectPropertiesContract;
	private readonly _array_aliases: TypeScriptFactoryArrayAliasesContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module variable collection_. **/
	private variable_declarations(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		const visit = (node: ts.Node): void => {
			if (this._callables.is_function_like(node)) {
				return;
			}
			if (this._callables.is_class_like(node)) {
				return;
			}
			if (this._members.is_variable_declaration(node)) {
				declarations.push(node);
				return;
			}
			this._traversal.for_each_child(node, visit);
		};
		visit(this._source_file);
		return declarations;
	}

	/** Responsibilities: _nested object factory names_. **/
	private append_binding_name(name: ts.BindingName, names: Set<string>): void {
		if (this._expressions.is_identifier(name)) {
			names.add(name.text);
			return;
		}
		for (const element of name.elements) {
			if (this._members.is_binding_element(element)) {
				this.append_binding_name(element.name, names);
			}
		}
	}

	/** Responsibilities: _property callable body lookup_. **/
	private append_property_bodies(
		receiver: ts.Expression,
		property_name: string,
		bodies: ts.FunctionLikeDeclarationBase[],
	): void {
		const source = this._expression_names.unwrap_transparent_expression(receiver);
		if (!this._expressions.is_identifier(source)) {
			return;
		}
		const object = this._object_sources.get(source.text);
		if (object === undefined) {
			return;
		}
		const property_context = this._properties.property_context(object, property_name);
		for (const body of property_context.expressions().values()) {
			bodies.push(body);
		}
	}

	/** Responsibilities: _initialization object factory aliases_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expressions = ast_adapters.expressions.shape;
		this._traversal = ast_adapters.compiler.traversal;
		this._typescript = ast_adapters.typescript;
		this._expression_names = expression_names;
		this._source_file = source_file;
		this._object_source_registry = new TypeScriptFactoryObjectSources(
			source_file,
			expression_names,
			ast_adapters.typescript,
		);
		this._object_sources = this._object_source_registry.values();
		this._array_aliases = new TypeScriptFactoryArrayAliases(source_file, expression_names, ast_adapters);
		this._properties = new TypeScriptFactoryObjectProperties(
			this._object_sources,
			this._array_aliases,
			this._expression_names,
			ast_adapters,
		);
	}

	/** Responsibilities: _factory expression alias_. **/
	public append_expression(
		declaration: ts.VariableDeclaration,
		name: string,
		expressions: Map<string, ts.FunctionLikeDeclarationBase>,
	): void {
		if (!this._members.is_object_pattern(declaration.name)) {
			return;
		}
		if (declaration.initializer === undefined) {
			return;
		}
		const binding = new TypeScriptFactoryObjectBinding(
			{
				binding: declaration.name,
				initializer: declaration.initializer,
				name,
				expression_names: this._expression_names,
				object_sources: this._object_sources,
				properties: this._properties,
			},
			this._typescript,
		);
		binding.append_expressions(expressions);
	}

	/** Responsibilities: _collection object factory names_. **/
	public names(): ReadonlySet<string> {
		const names = new Set<string>();
		for (const declaration of this.variable_declarations()) {
			if (!this._members.is_object_pattern(declaration.name)) {
				continue;
			}
			for (const element of declaration.name.elements) {
				if (this._members.is_binding_element(element)) {
					this.append_binding_name(element.name, names);
				}
			}
		}
		return names;
	}

	/** Responsibilities: _resolution object factory source_. **/
	public source(declaration: ts.VariableDeclaration, name: string): string {
		if (!this._members.is_object_pattern(declaration.name)) {
			return "";
		}
		if (declaration.initializer === undefined) {
			return "";
		}
		const binding = new TypeScriptFactoryObjectBinding(
			{
				binding: declaration.name,
				initializer: declaration.initializer,
				name,
				expression_names: this._expression_names,
				object_sources: this._object_sources,
				properties: this._properties,
			},
			this._typescript,
		);
		return binding.source();
	}

	/** Responsibilities: _object factory property bodies_. **/
	public property_bodies(expression: ts.Expression): readonly ts.FunctionLikeDeclarationBase[] {
		if (this._expressions.is_property_access(expression)) {
			const bodies: ts.FunctionLikeDeclarationBase[] = [];
			this.append_property_bodies(expression.expression, expression.name.text, bodies);
			return bodies;
		}
		if (this._expressions.is_element_access(expression)) {
			const bodies: ts.FunctionLikeDeclarationBase[] = [];
			const argument = expression.argumentExpression;
			let property_name = "";
			if (argument !== undefined) {
				property_name = argument.getText().replace(/^['"`]|['"`]$/g, "");
			}
			this.append_property_bodies(expression.expression, property_name, bodies);
			return bodies;
		}
		return [];
	}
}
