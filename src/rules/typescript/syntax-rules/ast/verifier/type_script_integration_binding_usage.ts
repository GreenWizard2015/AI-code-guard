import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { IntegrationScopeShadows } from "src/rules/typescript/syntax-rules/ast/verifier/integration_scope_shadows";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstTraversalAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _integration import reference analysis_, _binding usage traversal_. **/
export class TypeScriptIntegrationBindingUsage {
	private readonly _scope: ts.Node;
	private readonly _bindings: ReadonlyMap<string, string>;
	private readonly _scope_analysis: IntegrationScopeShadows;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;

	/** Responsibilities: _nonreferential property names_. **/
	private is_property_name(identifier_node: ts.Identifier): boolean {
		const parent = identifier_node.parent;
		if (this._expressions.is_property_access(parent)) {
			return parent.name === identifier_node;
		}
		if (this._expressions.is_property_assignment(parent)) {
			return parent.name === identifier_node;
		}
		return false;
	}

	/** Responsibilities: _import binding reference traversal_. **/
	private binding_used(scope_node: ts.Node): boolean {
		if (this._type_nodes.is_type_node(scope_node)) {
			return false;
		}
		if (this._expressions.is_identifier(scope_node) && this.import_reference(scope_node)) {
			return true;
		}
		let found = false;
		this._traversal.for_each_child(scope_node, (child) => {
			if (!found) {
				found = this.binding_used(child);
			}
		});
		return found;
	}

	/** Responsibilities: _declaration name classification_. **/
	private declaration_name(binding_name: ts.Identifier): boolean {
		const parent = binding_name.parent;
		if (this._members.is_variable_declaration(parent)) {
			return parent.name === binding_name;
		}
		if (this._members.is_parameter(parent)) {
			return parent.name === binding_name;
		}
		if (this._callables.is_function_declaration(parent)) {
			return parent.name === binding_name;
		}
		return false;
	}

	/** Responsibilities: _scoped import reference setup_. **/
	public constructor(
		usage_scope: ts.Node,
		imported_bindings: ReadonlyMap<string, string>,
		adapters: TypeScriptAstAdapterDependencies,
	) {
		this._scope = usage_scope;
		this._bindings = imported_bindings;
		this._scope_analysis = new IntegrationScopeShadows(usage_scope, adapters);
		this._type_nodes = adapters.module_analysis.type_nodes;
		this._expressions = adapters.expressions.shape;
		this._traversal = adapters.compiler.traversal;
		this._members = adapters.declarations.members;
		this._callables = adapters.declarations.callables;
	}

	/** Responsibilities: _scoped import reference_. **/
	public import_reference(reference: ts.Identifier): boolean {
		const property_name = this.is_property_name(reference);
		const declaration_name = this.declaration_name(reference);
		const binding_used = this._bindings.has(reference.text) && !this._scope_analysis.shadowed(reference);
		const imported_reference = !property_name && !declaration_name;
		return imported_reference && binding_used;
	}

	/** Responsibilities: _scoped integration reference check_. **/
	public scoped_references(): boolean {
		return this.binding_used(this._scope);
	}
}
