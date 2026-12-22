import type { ModuleBindingAdapterProtocol } from "src/project_protocols";
import { TypeScriptNamingTypeCandidates } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/type_script_naming_type_candidates";
import { TypeScriptNamingCandidateKind } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type { TypeScriptNamingCandidatesContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/naming/types";
import type {
	TypeScriptNamingCandidateEligibilityContract,
	TypeScriptNamingTypeCandidatesContract,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { NamingCandidates } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _naming candidate extraction_, _declaration classification_. **/
export class TypeScriptNamingCandidates implements TypeScriptNamingCandidatesContract {
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expressions: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _module_bindings: ModuleBindingAdapterProtocol;
	private readonly _eligibility: TypeScriptNamingCandidateEligibilityContract;
	private readonly _type_candidates: TypeScriptNamingTypeCandidatesContract;

	/** Responsibilities: _binding pattern identifier extraction_. **/
	private binding_identifiers(name: ts.BindingName): ts.Identifier[] {
		if (this._expressions.is_identifier(name)) {
			return [name];
		}
		const identifiers: ts.Identifier[] = [];
		for (const element of name.elements) {
			if (this._members.is_binding_element(element)) {
				identifiers.push(...this.binding_identifiers(element.name));
			}
		}
		return identifiers;
	}

	/** Responsibilities: _symbol candidate construction_. **/
	private symbol_candidates(name: ts.Node, owner: ts.Node): NamingCandidates {
		const source_file = owner.getSourceFile();
		return {
			symbols: [
				{
					name: name.getText(source_file),
					line: source_file.getLineAndCharacterOfPosition(owner.getStart(source_file)).line,
				},
			],
			declarations: [],
		};
	}

	/** Responsibilities: _binding declaration candidate construction_. **/
	private binding_candidates(binding_node: ts.Node): NamingCandidates {
		if (!this._members.is_variable_declaration(binding_node)) {
			return { symbols: [], declarations: [] };
		}
		const source_file = binding_node.getSourceFile();
		return {
			symbols: this.binding_identifiers(binding_node.name).map((identifier) => ({
				name: identifier.text,
				line: source_file.getLineAndCharacterOfPosition(identifier.getStart(source_file)).line,
			})),
			declarations: [],
		};
	}

	/** Responsibilities: _import alias candidate resolution_. **/
	private import_candidates(import_node: ts.Node): NamingCandidates {
		const modules = this._module_bindings;
		if (modules.is_import_specifier(import_node)) {
			return this.symbol_candidates(import_node.name, import_node);
		}
		if (modules.is_namespace_import(import_node)) {
			return this.symbol_candidates(import_node.name, import_node);
		}
		if (!modules.is_import_clause(import_node) || import_node.name === undefined) {
			return { symbols: [], declarations: [] };
		}
		return this.symbol_candidates(import_node.name, import_node);
	}

	/** Responsibilities: _callable declaration candidate resolution_. **/
	private callable_candidates(callable_node: ts.Node): NamingCandidates {
		if (this._callables.is_function_declaration(callable_node)) {
			if (callable_node.name !== undefined) {
				return this.symbol_candidates(callable_node.name, callable_node);
			}
			return { symbols: [], declarations: [] };
		}
		if (this._callables.is_method_declaration(callable_node)) {
			return this.symbol_candidates(callable_node.name, callable_node);
		}
		if (this._members.is_method_signature(callable_node)) {
			return this.symbol_candidates(callable_node.name, callable_node);
		}
		if (this._members.is_parameter(callable_node)) {
			return this.symbol_candidates(callable_node.name, callable_node);
		}
		return { symbols: [], declarations: [] };
	}

	/** Responsibilities: _property declaration candidate resolution_. **/
	private property_candidates(property_node: ts.Node): NamingCandidates {
		if (this._members.is_property_declaration(property_node)) {
			return this.symbol_candidates(property_node.name, property_node);
		}
		if (this._members.is_property_signature(property_node)) {
			return this.symbol_candidates(property_node.name, property_node);
		}
		return { symbols: [], declarations: [] };
	}

	/** Responsibilities: _naming candidate adapter dependencies_. **/
	public constructor(
		ast_adapters: TypeScriptAstAdapterDependencies,
		eligibility: TypeScriptNamingCandidateEligibilityContract,
	) {
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expressions = ast_adapters.expressions.shape;
		this._module_bindings = ast_adapters.module_analysis.module_bindings;
		this._eligibility = eligibility;
		this._type_candidates = new TypeScriptNamingTypeCandidates(this._callables, ast_adapters.declarations.named);
	}

	/** Responsibilities: _node-kind naming candidate resolution_. **/
	public candidates_for(node: ts.Node): NamingCandidates {
		const kind = this._eligibility.candidate_kind(node);
		if (kind === TypeScriptNamingCandidateKind.Binding) {
			return this.binding_candidates(node);
		}
		if (kind === TypeScriptNamingCandidateKind.Import) {
			return this.import_candidates(node);
		}
		if (kind === TypeScriptNamingCandidateKind.Callable) {
			return this.callable_candidates(node);
		}
		if (kind === TypeScriptNamingCandidateKind.Property) {
			return this.property_candidates(node);
		}
		if (kind === TypeScriptNamingCandidateKind.Type) {
			return this._type_candidates.candidates_for(node);
		}
		return { symbols: [], declarations: [] };
	}
}
