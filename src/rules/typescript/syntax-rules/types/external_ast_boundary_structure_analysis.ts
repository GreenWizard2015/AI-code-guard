import {
	EXTERNAL_ADAPTER_PROTOCOL_NAMES,
	TYPESCRIPT_CACHE_OWNER,
	TYPESCRIPT_TYPE_PREFIX,
	UNDEFINED_TYPE_NAME,
} from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAnalysisAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptModuleCallableDeclarationAdapterProtocol,
	TypeScriptModuleMemberDeclarationAdapterProtocol,
	TypeScriptModuleSyntaxAdapterProtocol,
} from "src/type_script_module_match_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _external API protocol analysis_, _external guard protocol analysis_. **/
export class ExternalAstBoundaryStructureAnalysis {
	private readonly _typescript_type: RegExp;
	private readonly _refinement_type: RegExp;
	private readonly _module_analysis: TypeScriptModuleAnalysisAdapterProtocol;
	private readonly _callables: TypeScriptModuleCallableDeclarationAdapterProtocol;
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _member_declarations: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _refinement type recognition_. **/
	private refinement(parts: readonly string[]): boolean {
		if (parts.length !== 2) {
			return false;
		}
		let base = "";
		let refinement = "";
		let component_count = 0;
		for (const component of parts) {
			if (component_count === 0) {
				base = component;
			} else {
				refinement = component;
			}
			component_count += 1;
		}
		return this._typescript_type.test(base) && this._refinement_type.test(refinement);
	}

	/** Responsibilities: _guard target recognition_. **/
	private matches(type: string): boolean {
		const components = type.split("&").map((part) => part.trim());
		if (components.length === 1) {
			return components.every((component) => this._typescript_type.test(component));
		}
		return components.length === 2 && this.refinement(components);
	}

	/** Responsibilities: _adapter protocol declaration lookup_. **/
	private has_adapter_protocol(source_file: ts.SourceFile): boolean {
		if (!this.imports_typescript(source_file, true)) {
			return false;
		}
		for (const statement of source_file.statements) {
			const includes_typescript_api = this._callables.interface_declaration(statement).visit(
				(declaration) => {
					if (!EXTERNAL_ADAPTER_PROTOCOL_NAMES.has(declaration.name.text)) {
						return false;
					}
					return (declaration.heritageClauses ?? [])
						.flatMap((clause) => clause.types)
						.some((heritage_type) => /^Pick\s*<\s*typeof\s+ts\s*,/u.test(heritage_type.getText()));
				},
				() => false,
			);
			if (includes_typescript_api) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _guard input type recognition_. **/
	private guard_input_type(parameter: ts.ParameterDeclaration): boolean {
		const parameter_type = parameter.type;
		if (parameter_type === undefined) {
			return false;
		}
		return this._syntax.identifier(parameter.name).visit(
			() => {
				const parameter_types = parameter_type
					.getText()
					.split("|")
					.map((part) => part.trim());
				return parameter_types.every((type) => type === UNDEFINED_TYPE_NAME || /^ts\.[A-Za-z_$][\w$]*$/u.test(type));
			},
			() => false,
		);
	}

	/** Responsibilities: _guard method signature validation_. **/
	private guard_signature(candidate_member: ts.Node): boolean {
		if (!this._members.is_method_signature(candidate_member) || candidate_member.type === undefined) {
			return false;
		}
		const parameter = candidate_member.parameters[0];
		if (parameter === undefined || !this.guard_input_type(parameter)) {
			return false;
		}
		const guard = /^([A-Za-z_$][\w$]*)\s+is\s+(.+)$/u.exec(candidate_member.type.getText());
		if (guard === null || guard[1] === undefined || guard[2] === undefined) {
			return false;
		}
		return this.guard_result(guard[1], guard[2], parameter.name.getText());
	}

	/** Responsibilities: _guard result type validation_. **/
	private guard_result(guard_name: string, guarded_types: string, parameter_name: string): boolean {
		if (guard_name !== parameter_name) {
			return false;
		}
		const result_types = guarded_types.split("|").map((part) => part.trim());
		return result_types.length > 0 && result_types.every((type) => this.matches(type));
	}

	/** Responsibilities: _adapter protocol ownership lookup_. **/
	private inside_adapter_protocol(protocol_member: ts.Node): boolean {
		let owner: ts.Node | undefined = protocol_member.parent;
		while (
			owner !== undefined &&
			!this._callables.interface_declaration(owner).visit(
				() => true,
				() => false,
			)
		) {
			owner = owner.parent;
		}
		if (owner === undefined) {
			return false;
		}
		return this._callables.interface_declaration(owner).visit(
			(declaration) => EXTERNAL_ADAPTER_PROTOCOL_NAMES.has(declaration.name.text),
			() => false,
		);
	}

	/** Responsibilities: _AST descendant containment_. **/
	private contains_node(owner: ts.Node, descendant: ts.Node): boolean {
		let current: ts.Node | undefined = descendant;
		while (current !== undefined) {
			if (current === owner) {
				return true;
			}
			current = current.parent;
		}
		return false;
	}

	/** Responsibilities: _protocol analysis initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._typescript_type = /^ts\.[A-Za-z_$][\w$]*$/u;
		this._refinement_type =
			/^\{\s*(?:readonly\s+)?[A-Za-z_$][\w$]*:\s*ts\.[A-Za-z_$][\w$]*(?:\s*;\s*(?:readonly\s+)?[A-Za-z_$][\w$]*:\s*ts\.[A-Za-z_$][\w$]*)*\s*;?\s*\}$/u;
		this._module_analysis = ast_adapters.typescript.module_analysis;
		this._callables = ast_adapters.typescript.callable_declaration;
		this._syntax = ast_adapters.typescript.syntax;
		this._member_declarations = ast_adapters.typescript.member_declaration;
		this._members = ast_adapters.declarations.members;
	}

	/** Responsibilities: _TypeScript module import recognition_. **/
	public imports_typescript(source_file: ts.SourceFile, include_type_only = false): boolean {
		for (const statement of source_file.statements) {
			const found = this._module_analysis.string_specifier_import(statement).visit(
				(module_import) => {
					if (module_import.module_specifier().text !== TYPESCRIPT_CACHE_OWNER) {
						return false;
					}
					const import_clause = module_import.declaration().importClause;
					if (import_clause === undefined || (import_clause.isTypeOnly && !include_type_only)) {
						return false;
					}
					const default_import = import_clause.name;
					return default_import !== undefined && default_import.text === "ts";
				},
				() => false,
			);
			if (found) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _guard protocol member recognition_. **/
	public guard_protocol_member(guard_member: ts.Node): boolean {
		const has_import = this.imports_typescript(guard_member.getSourceFile(), true);
		if (!has_import || !this.guard_signature(guard_member)) {
			return false;
		}
		const owner = guard_member.parent;
		return this._callables.interface_declaration(owner).visit(
			(declaration) => EXTERNAL_ADAPTER_PROTOCOL_NAMES.has(declaration.name.text),
			() => false,
		);
	}

	/** Responsibilities: _external protocol member recognition_. **/
	public api_protocol_member(protocol_member: ts.Node): boolean {
		const source_file = protocol_member.getSourceFile();
		if (!this.imports_typescript(source_file, true) || !/\bts\s*\./u.test(protocol_member.getText())) {
			return false;
		}
		return this.inside_adapter_protocol(protocol_member);
	}

	/** Responsibilities: _external TypeScript alias containment_. **/
	public contains_external_alias(candidate_node: ts.Node): boolean {
		const source_file = candidate_node.getSourceFile();
		if (!this.has_adapter_protocol(source_file)) {
			return false;
		}
		for (const statement of source_file.statements) {
			const contains_alias = this._member_declarations.type_alias_declaration(statement).visit(
				(declaration) =>
					declaration.name.text.startsWith(TYPESCRIPT_TYPE_PREFIX) &&
					/\bts\s*\./u.test(declaration.type.getText()) &&
					this.contains_node(declaration, candidate_node),
				() => false,
			);
			if (contains_alias) {
				return true;
			}
		}
		return false;
	}
}
