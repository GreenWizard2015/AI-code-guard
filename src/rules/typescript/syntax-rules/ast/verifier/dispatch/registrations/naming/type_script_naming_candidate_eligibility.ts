import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import { TypeScriptAdapterMemberIndex } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/type_script_adapter_member_index";
import { TypeScriptNamingCandidateKind } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type { TypeScriptAdapterMemberIndexContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type { TypeScriptNamingCandidateEligibilityContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { ExternalAstAdapterDelegateAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_adapter_delegate_analysis";
import { ExternalAstBoundaryStructureAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_boundary_structure_analysis";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstNamedDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _naming candidate eligibility_, _candidate kind classification_. **/
export class TypeScriptNamingCandidateEligibility implements TypeScriptNamingCandidateEligibilityContract {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _adapter_members: TypeScriptAdapterMemberIndexContract;
	private readonly _external_ast_protocols: ExternalAstBoundaryStructureAnalysis;
	private readonly _external_ast_delegates: ExternalAstAdapterDelegateAnalysis;

	/** Responsibilities: _import candidate classification_. **/
	private import_candidate(import_node: ts.Node): boolean {
		if (this._module_bindings.is_import_clause(import_node)) {
			return import_node.name !== undefined;
		}
		if (this._module_bindings.is_import_specifier(import_node)) {
			return true;
		}
		return this._module_bindings.is_namespace_import(import_node);
	}

	/** Responsibilities: _API predicate eligibility_. **/
	private api_candidate(api_declaration: ts.Node): boolean {
		if (this._external_ast_protocols.api_protocol_member(api_declaration)) {
			return false;
		}
		const source_uses_typescript = this._external_ast_protocols.imports_typescript(api_declaration.getSourceFile());
		if (this._external_ast_delegates.external_api_delegate(api_declaration, source_uses_typescript)) {
			return false;
		}
		if (!this._adapter_members.api_predicate(api_declaration)) {
			return true;
		}
		return !this._adapter_members.protocol_member(api_declaration);
	}

	/** Responsibilities: _callable candidate classification_. **/
	private callable_candidate(callable_declaration: ts.Node): boolean {
		if (this._callables.is_function_declaration(callable_declaration)) {
			if (callable_declaration.name === undefined) {
				return false;
			}
			return this.api_candidate(callable_declaration);
		}
		if (this._callables.is_method_declaration(callable_declaration)) {
			return this.api_candidate(callable_declaration);
		}
		if (this._members.is_method_signature(callable_declaration)) {
			return this.api_candidate(callable_declaration);
		}
		if (this._members.is_parameter(callable_declaration)) {
			return this.api_candidate(callable_declaration);
		}
		return false;
	}

	/** Responsibilities: _property candidate classification_. **/
	private property_candidate(property_node: ts.Node): boolean {
		if (this._members.is_property_declaration(property_node)) {
			return true;
		}
		return this._members.is_property_signature(property_node);
	}

	/** Responsibilities: _type candidate classification_. **/
	private type_candidate(type_node: ts.Node): boolean {
		if (this._callables.is_class_declaration(type_node) || this._callables.is_class_expression(type_node)) {
			return type_node.name !== undefined;
		}
		if (this._named.is_interface_declaration(type_node)) {
			return true;
		}
		if (this._named.is_type_alias(type_node)) {
			return true;
		}
		return this._named.is_enum_declaration(type_node);
	}

	/** Responsibilities: _candidate classification dependencies_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named = ast_adapters.declarations.named;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._adapter_members = new TypeScriptAdapterMemberIndex(
			this._callables,
			this._members,
			this._named,
			ast_adapters.expressions.shape,
		);
		this._external_ast_protocols = new ExternalAstBoundaryStructureAnalysis(ast_adapters);
		this._external_ast_delegates = new ExternalAstAdapterDelegateAnalysis(ast_adapters);
	}

	/** Responsibilities: _candidate kind resolution_. **/
	/** Responsibilities: _candidate kind resolution_. **/
	public candidate_kind(candidate_node: ts.Node): TypeScriptNamingCandidateKind {
		if (this._members.is_variable_declaration(candidate_node)) {
			return TypeScriptNamingCandidateKind.Binding;
		}
		if (this.import_candidate(candidate_node)) {
			return TypeScriptNamingCandidateKind.Import;
		}
		if (this.callable_candidate(candidate_node)) {
			return TypeScriptNamingCandidateKind.Callable;
		}
		if (this.property_candidate(candidate_node)) {
			return TypeScriptNamingCandidateKind.Property;
		}
		if (this.type_candidate(candidate_node)) {
			return TypeScriptNamingCandidateKind.Type;
		}
		return TypeScriptNamingCandidateKind.None;
	}
}
