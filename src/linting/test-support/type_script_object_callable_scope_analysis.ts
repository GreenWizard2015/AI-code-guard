import type { StringSetMap } from "src/analysis_types";
import type {
	TypeScriptCallableTypeBindingsContract,
	TypeScriptObjectCallableScopeAnalysisContract,
	TypeScriptObjectCallableScopeAnalysisOptions,
} from "src/linting/test-support/protocols";
import { TypeScriptCallableTypeBindings } from "src/linting/test-support/type_script_callable_type_bindings";
import { TypeScriptTypedCallableBindings } from "src/parser/typescript-aliases/callables/type_script_typed_callable_bindings";
import type {
	TypeScriptCallableTypePropertiesContract,
	TypeScriptExpressionAliasesContract,
	TypeScriptTypedCallableBindingsContract,
} from "src/typescript_runtime_protocols";
import type {
	TypeScriptIdentifierAliasQuery,
	TypeScriptInstanceAliasQuery,
	TypeScriptObjectAliasQuery,
	TypeScriptObjectCallableScopeAstAdapters,
} from "src/linting/test-support/types";
import type ts from "typescript";

/** Responsibilities: _typed scope state_, _callable alias propagation_. **/
export class TypeScriptObjectCallableScopeAnalysis implements TypeScriptObjectCallableScopeAnalysisContract {
	private readonly _root: ts.Node;
	private readonly _property_names: TypeScriptCallableTypePropertiesContract;
	private readonly _expression_aliases: TypeScriptExpressionAliasesContract;
	private readonly _contract_bindings: TypeScriptCallableTypeBindingsContract;
	private readonly _typed_callable_bindings: TypeScriptTypedCallableBindingsContract;
	private readonly _aliases: Set<string>;
	private readonly _objects: StringSetMap;
	private readonly _interfaces: StringSetMap;
	private readonly _ast_adapters: TypeScriptObjectCallableScopeAstAdapters;

	/** Responsibilities: _alias registration_. **/
	private append_name(name: string): boolean {
		if (name.length === 0 || this._aliases.has(name)) {
			return false;
		}
		this._aliases.add(name);
		return true;
	}

	/** Responsibilities: _typed instance alias registration_. **/
	private append_instance_alias(query: TypeScriptInstanceAliasQuery): boolean {
		const { shape } = this._ast_adapters.expressions;
		if (!shape.is_identifier(query.expression.expression)) {
			return false;
		}
		const properties = this._interfaces.get(query.expression.expression.text);
		if (properties === undefined || this._objects.has(query.target.text)) {
			return false;
		}
		this._objects.set(query.target.text, properties);
		return true;
	}

	/** Responsibilities: _typed object alias registration_. **/
	private append_identifier_alias(query: TypeScriptIdentifierAliasQuery): boolean {
		if (this._objects.has(query.target.text)) {
			return false;
		}
		let properties = this._objects.get(query.source.text);
		if (properties === undefined) {
			properties = this._interfaces.get(query.source.text);
		}
		if (properties === undefined) {
			return false;
		}
		this._objects.set(query.target.text, properties);
		return true;
	}

	/** Responsibilities: _typed object alias registration_. **/
	private append_object_alias(query: TypeScriptObjectAliasQuery): boolean {
		const { shape } = this._ast_adapters.expressions;
		const current = this._expression_aliases.unwrapped(query.initializer);
		if (shape.is_new_expression(current)) {
			return this.append_instance_alias({ target: query.target, expression: current });
		}
		if (shape.is_identifier(current)) {
			return this.append_identifier_alias({ target: query.target, source: current });
		}
		return false;
	}

	/** Responsibilities: _typed binding element registration_. **/
	private append_binding_element(element: ts.BindingElement, source_properties: Set<string>): boolean {
		const { shape } = this._ast_adapters.expressions;
		if (!shape.is_identifier(element.name)) {
			return false;
		}
		let source_name = element.name.text;
		if (element.propertyName !== undefined) {
			source_name = this._property_names.property_name(element.propertyName);
		}
		if (!source_properties.has(source_name)) {
			return false;
		}
		return this.append_name(element.name.text);
	}

	/** Responsibilities: _property alias collection_. **/
	private append_object_properties(binding: ts.ObjectBindingPattern, source_name: string): boolean {
		let source_properties = this._objects.get(source_name);
		if (source_properties === undefined) {
			source_properties = this._interfaces.get(source_name);
		}
		if (source_properties === undefined) {
			return false;
		}
		let changed = false;
		for (const element of binding.elements) {
			if (this.append_binding_element(element, source_properties)) {
				changed = true;
			}
		}
		return changed;
	}

	/** Responsibilities: _typed object destructuring_. **/
	private append_object_binding(binding: ts.ObjectBindingPattern, initializer: ts.Expression): boolean {
		const { shape } = this._ast_adapters.expressions;
		const current = this._expression_aliases.unwrapped(initializer);
		if (shape.is_identifier(current)) {
			return this.append_object_properties(binding, current.text);
		}
		if (
			!shape.is_new_expression(current) ||
			!shape.is_identifier(current.expression)
		) {
			return false;
		}
		return this.append_object_properties(binding, current.expression.text);
	}

	/** Responsibilities: _typed variable processing_. **/
	private append_variable(declaration: ts.VariableDeclaration): boolean {
		if (declaration.initializer === undefined) {
			this._typed_callable_bindings.variable(declaration);
			return false;
		}
		const { members } = this._ast_adapters.declarations;
		const { shape } = this._ast_adapters.expressions;
		if (members.is_object_pattern(declaration.name)) {
			return this.append_object_binding(declaration.name, declaration.initializer);
		}
		if (!shape.is_identifier(declaration.name)) {
			return false;
		}
		return this.append_object_alias({ target: declaration.name, initializer: declaration.initializer });
	}

	/** Responsibilities: _typed object AST traversal_. **/
	private append_node(node: ts.Node): boolean {
		const { members, callables } = this._ast_adapters.declarations;
		let changed = this._contract_bindings.append(node);
		if (
			members.is_variable_declaration(node) &&
			this.append_variable(node)
		) {
			changed = true;
		}
		if (node !== this._root && callables.is_function_like(node)) {
			return changed;
		}
		node.forEachChild((child) => {
			if (this.append_node(child)) {
				changed = true;
			}
		});
		return changed;
	}

	/** Responsibilities: _scope analysis setup_. **/
	public constructor(options: TypeScriptObjectCallableScopeAnalysisOptions) {
		this._root = options.root;
		this._property_names = options.property_names;
		this._expression_aliases = options.expression_aliases;
		this._aliases = new Set();
		this._objects = new Map();
		this._interfaces = new Map();
		this._ast_adapters = options.ast_adapters;
		this._typed_callable_bindings = new TypeScriptTypedCallableBindings(
			this._objects,
			this._interfaces,
			this._property_names,
			options.ast_adapters,
			true,
		);
		this._contract_bindings = new TypeScriptCallableTypeBindings(
			this._interfaces,
			this._typed_callable_bindings,
			{ declarations: options.ast_adapters.declarations },
		);
	}

	/** Responsibilities: _typed object scope pass_. **/
	public append(): boolean {
		return this.append_node(this._root);
	}

	/** Responsibilities: _typed object alias result_. **/
	public names(): ReadonlySet<string> {
		return this._aliases;
	}
}
