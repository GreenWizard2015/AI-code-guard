import type { TypeScriptDeclarationNameIndexContract } from "src/analysis_protocols";
import type { TypeScriptDeclarationNameLookup as DeclarationNameLookup } from "src/model/ast/declarations/types";
import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { NamedLine } from "src/types";
import type ts from "typescript";

/** Responsibilities: _declaration name resolution_, _AST declaration-name caching_. **/
export class TypeScriptDeclarationNameIndex implements TypeScriptDeclarationNameIndexContract {
	private readonly _names: WeakMap<ts.Node, ts.Node>;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _import declaration name lookup_. **/
	private import_name(import_candidate: ts.Node): DeclarationNameLookup {
		if (this._module_bindings.is_import_specifier(import_candidate)) {
			return { matched: true, node: import_candidate.name };
		}
		if (this._module_bindings.is_namespace_import(import_candidate)) {
			return { matched: true, node: import_candidate.name };
		}
		if (this._module_bindings.is_import_clause(import_candidate)) {
			let node: ts.Node = import_candidate;
			if (import_candidate.name !== undefined) {
				node = import_candidate.name;
			}
			return { matched: true, node };
		}
		return { matched: false, node: import_candidate };
	}

	/** Responsibilities: _callable declaration name lookup_. **/
	private callable_declaration_name(callable_candidate: ts.Node): DeclarationNameLookup {
		if (this._callables.is_function_declaration(callable_candidate)) {
			let node: ts.Node = callable_candidate;
			if (callable_candidate.name !== undefined) {
				node = callable_candidate.name;
			}
			return { matched: true, node };
		}
		if (this._callables.is_class_declaration(callable_candidate)) {
			let node: ts.Node = callable_candidate;
			if (callable_candidate.name !== undefined) {
				node = callable_candidate.name;
			}
			return { matched: true, node };
		}
		return { matched: false, node: callable_candidate };
	}

	/** Responsibilities: _named declaration name lookup_. **/
	private named_declaration_name(named_candidate: ts.Node): DeclarationNameLookup {
		if (this._named.is_interface_declaration(named_candidate)) {
			return { matched: true, node: named_candidate.name };
		}
		if (this._named.is_type_alias(named_candidate)) {
			return { matched: true, node: named_candidate.name };
		}
		if (this._named.is_enum_declaration(named_candidate)) {
			return { matched: true, node: named_candidate.name };
		}
		return { matched: false, node: named_candidate };
	}

	/** Responsibilities: _declaration name lookup_. **/
	private declaration_name(declaration_candidate: ts.Node): DeclarationNameLookup {
		const import_name = this.import_name(declaration_candidate);
		if (import_name.matched) {
			return import_name;
		}
		const callable_name = this.callable_declaration_name(declaration_candidate);
		if (callable_name.matched) {
			return callable_name;
		}
		return this.named_declaration_name(declaration_candidate);
	}

	/** Responsibilities: _callable member name lookup_. **/
	private callable_member_name(method_candidate: ts.Node): DeclarationNameLookup {
		if (this._callables.is_method_declaration(method_candidate)) {
			return { matched: true, node: method_candidate.name };
		}
		return { matched: false, node: method_candidate };
	}

	/** Responsibilities: _property member name lookup_. **/
	private property_member_name(property_candidate: ts.Node): DeclarationNameLookup {
		if (this._members.is_method_signature(property_candidate)) {
			return { matched: true, node: property_candidate.name };
		}
		if (this._members.is_property_declaration(property_candidate)) {
			return { matched: true, node: property_candidate.name };
		}
		if (this._members.is_property_signature(property_candidate)) {
			return { matched: true, node: property_candidate.name };
		}
		if (this._members.is_parameter(property_candidate)) {
			return { matched: true, node: property_candidate.name };
		}
		return { matched: false, node: property_candidate };
	}

	/** Responsibilities: _binding member name lookup_. **/
	private binding_member_name(binding_candidate: ts.Node): DeclarationNameLookup {
		const type_parameter_lookup = this._named.type_parameter<DeclarationNameLookup>(
			binding_candidate,
			(declaration) => ({ matched: true, node: declaration.name }),
			() => ({ matched: false, node: binding_candidate }),
		);
		if (type_parameter_lookup.matched) {
			return type_parameter_lookup;
		}
		if (this._members.is_variable_declaration(binding_candidate)) {
			return { matched: true, node: binding_candidate.name };
		}
		if (this._members.is_binding_element(binding_candidate)) {
			return { matched: true, node: binding_candidate.name };
		}
		if (this._expression_shape.is_property_assignment(binding_candidate)) {
			return { matched: true, node: binding_candidate.name };
		}
		return { matched: false, node: binding_candidate };
	}

	/** Responsibilities: _member declaration name_. **/
	private member_name(member_candidate: ts.Node): ts.Node {
		const callable_name = this.callable_member_name(member_candidate);
		if (callable_name.matched) {
			return callable_name.node;
		}
		const property_name = this.property_member_name(member_candidate);
		if (property_name.matched) {
			return property_name.node;
		}
		const binding_name = this.binding_member_name(member_candidate);
		if (binding_name.matched) {
			return binding_name.node;
		}
		return member_candidate;
	}

	/** Responsibilities: _declaration name index initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._names = new WeakMap<ts.Node, ts.Node>();
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named = ast_adapters.declarations.named;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _declaration identifier lookup_. **/
	public name_node(candidate_node: ts.Node): ts.Node {
		const cached = this._names.get(candidate_node);
		if (cached !== undefined) {
			return cached;
		}
		const declaration_name = this.declaration_name(candidate_node);
		let name = declaration_name.node;
		if (!declaration_name.matched) {
			name = this.member_name(candidate_node);
		}
		this._names.set(candidate_node, name);
		return name;
	}

	/** Responsibilities: _declaration identifier classification_. **/
	public name_matches(declaration_node: ts.Node, identifier_node: ts.Node): boolean {
		return this.name_node(declaration_node) === identifier_node;
	}

	/** Responsibilities: _symbol reference classification_. **/
	public append_symbol_reference(identifier_candidate: ts.Node, line: number, references: NamedLine[]): void {
		if (!this._expression_shape.is_identifier(identifier_candidate)) {
			return;
		}
		if (this.name_matches(identifier_candidate.parent, identifier_candidate)) {
			return;
		}
		references.push({ name: identifier_candidate.text, line });
	}
}
