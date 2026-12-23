import { PROPERTY_HELPER_KIND } from "src/constants";
import { NAME_HELPER_KIND } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/constants";
import type {
	CallableHelperStringAliasValue,
	HelperCallback,
	HelperReference,
	HelperScopeCollectionRequest,
	HelperTraversal,
	HelperUsage,
	ObjectHelperProperty,
	ObjectHelperRequest,
	ObjectMethodHelper,
	ObjectValueHelper,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { TypeScriptIntegrationBindingUsage } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_integration_binding_usage";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _test helper discovery_, _reachable helper scopes_. **/
export class TypeScriptTestHelperScanner {
	private readonly _source_file: ts.SourceFile;
	private readonly _string_alias_value: CallableHelperStringAliasValue;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _object helper discovery_. **/
	private property_helpers(request: ObjectHelperRequest): HelperCallback[] {
		const helpers: HelperCallback[] = [];
		for (const property of request.object.properties) {
			const property_name = property.name;
			if (property_name === undefined) {
				continue;
			}
			const property_helpers = this._typescript.binding_analysis.supported_property_name(property_name).visit(
				(supported_name) =>
					this.property_helper({ property, owner_name: request.owner_name, property_name: supported_name.text() }),
				() => [],
			);
			helpers.push(...property_helpers);
		}
		return helpers;
	}

	/** Responsibilities: _object helper callback_. **/
	private property_helper(request: ObjectHelperProperty): HelperCallback[] {
		return this._typescript.callable_declaration.method_declaration(request.property).visit(
			(method) =>
				this.method_helper({
					method,
					owner_name: request.owner_name,
					property_name: request.property_name,
				}),
			() =>
				this._typescript.expression_shape.property_assignment(request.property).visit(
					(assignment) =>
						this.value_helper({
							assignment,
							owner_name: request.owner_name,
							property_name: request.property_name,
						}),
					() => [],
				),
		);
	}

	/** Responsibilities: _object method helper_. **/
	private method_helper(request: ObjectMethodHelper): HelperCallback[] {
		const { method, owner_name, property_name } = request;
		if (method.body === undefined) {
			return [];
		}
		return [
			{
				kind: PROPERTY_HELPER_KIND,
				name: "",
				owner_name,
				property_name,
				callback: method,
			},
		];
	}

	/** Responsibilities: _object callback value_. **/
	private value_helper(request: ObjectValueHelper): HelperCallback[] {
		const { assignment, owner_name, property_name } = request;
		const callback = assignment.initializer;
		return this._typescript.binding_analysis.callable_expression(callback).visit(
			(callable) => [
				{
					kind: PROPERTY_HELPER_KIND,
					name: "",
					owner_name,
					property_name,
					callback: callable.expression(),
				},
			],
			() => [],
		);
	}

	/** Responsibilities: _local helper discovery_. **/
	private append_helpers(request: HelperTraversal): void {
		const { node, helpers } = request;
		this._typescript.binding_analysis.named_function_body(node).visit(
			(function_body) => {
				helpers.push({
					kind: NAME_HELPER_KIND,
					name: function_body.name.text,
					owner_name: "",
					property_name: "",
					callback: function_body.declaration,
				});
			},
			() => undefined,
		);
		this._typescript.binding_analysis.initialized_named_variable(node).visit(
			(variable) => {
				this.append_variable_helpers(variable.name.text, variable.initializer, helpers);
			},
			() => undefined,
		);
		this._typescript.traversal.for_each_child(node, (child) => this.append_helpers({ node: child, helpers }));
	}

	/** Responsibilities: _variable helper discovery_. **/
	private append_variable_helpers(name: string, initializer: ts.Expression, helpers: HelperCallback[]): void {
		this._typescript.binding_analysis.callable_expression(initializer).visit(
			(callable) =>
				helpers.push({
					kind: NAME_HELPER_KIND,
					name,
					owner_name: "",
					property_name: "",
					callback: callable.expression(),
				}),
			() => undefined,
		);
		this._typescript.expression_shape.object_literal_expression(initializer).visit(
			(object) => helpers.push(...this.property_helpers({ owner_name: name, object })),
			() => undefined,
		);
	}

	/** Responsibilities: _local helper references_. **/
	private property_used(reference: HelperReference): boolean {
		const property_access_found = this._typescript.expression_shape.property_access_expression(reference.node).visit(
			(access) =>
				this._typescript.syntax.identifier(access.expression).visit(
					(identifier) => identifier.text === reference.owner_name && access.name.text === reference.property_name,
					() => false,
				),
			() =>
				this._typescript.expression_construction.element_access_expression(reference.node).visit(
					(access) => this.element_property_value(access, reference.owner_name, reference.property_name),
					() => false,
				),
		);
		if (property_access_found) {
			return true;
		}
		return this.child_property_used(reference);
	}

	/** Responsibilities: _child helper references_. **/
	private child_property_used(traversal: HelperReference): boolean {
		let found = false;
		this._typescript.traversal.for_each_child(traversal.node, (child) => {
			if (!found) {
				found = this.property_used({ ...traversal, node: child });
			}
		});
		return found;
	}

	/** Responsibilities: _element access helper value_. **/
	private element_property_value(
		access: ts.ElementAccessExpression,
		owner_name: string,
		property_name: string,
	): boolean {
		const argument = access.argumentExpression;
		if (argument === undefined) {
			return false;
		}
		return this._typescript.syntax.identifier(access.expression).visit(
			(identifier) => identifier.text === owner_name && this._string_alias_value(argument, access) === property_name,
			() => false,
		);
	}
	/** Responsibilities: _helper reachability_. **/
	private helper_used(request: HelperUsage): boolean {
		const { scope, helper } = request;
		const is_named = helper.kind === NAME_HELPER_KIND;
		let binding_name = helper.owner_name;
		if (is_named) {
			binding_name = helper.name;
		}
		const bindings = new Map([[binding_name, binding_name]]);
		const usage = new TypeScriptIntegrationBindingUsage(scope, bindings, this._ast_adapters);
		if (!usage.scoped_references()) {
			return false;
		}
		if (is_named) {
			return true;
		}
		return this.property_used({ node: scope, owner_name: helper.owner_name, property_name: helper.property_name });
	}

	/** Responsibilities: _reachable helper collection_. **/
	private append_scopes(request: HelperScopeCollectionRequest): void {
		for (const helper of request.helpers) {
			const body = helper.callback.body ?? helper.callback;
			if (request.visited.has(body)) {
				continue;
			}
			if (!this.helper_used({ scope: request.scope, helper })) {
				continue;
			}
			request.visited.add(body);
			request.scopes.push(body);
		}
	}

	/** Responsibilities: _source file binding_. **/
	public constructor(
		source_file: ts.SourceFile,
		string_alias_value: CallableHelperStringAliasValue,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._source_file = source_file;
		this._string_alias_value = string_alias_value;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
	}

	/** Responsibilities: _source helper inventory_. **/
	public helpers(): HelperCallback[] {
		const helpers: HelperCallback[] = [];
		this.append_helpers({ node: this._source_file, helpers });
		return helpers;
	}

	/** Responsibilities: _reachable helper scopes_. **/
	public scopes(callbacks: readonly ts.Node[]): ts.Node[] {
		const helpers = this.helpers();
		const scopes = [...callbacks];
		const visited = new Set<ts.Node>(scopes);
		for (const scope of scopes) {
			this.append_scopes({ scope, helpers, visited, scopes });
		}
		return scopes;
	}
}
