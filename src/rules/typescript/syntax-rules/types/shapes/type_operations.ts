import type { ASTSourceRuleContract } from "src/ast_verifier_protocols";
import { RULE_IDS } from "src/linting/constants";
import type { RuleContextContract } from "src/linting/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import { RuleParameters } from "src/rule_parameters";
import { ExternalAstAdapterDelegateAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_adapter_delegate_analysis";
import { ExternalAstBoundaryStructureAnalysis } from "src/rules/typescript/syntax-rules/types/external_ast_boundary_structure_analysis";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleCallableDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleDeclarationStructureAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleMemberDeclarationAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleSyntaxAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptTypeSyntaxClassifierAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import type { TypeScriptModuleTraversalAdapterProtocol } from "src/type_script_module_match_adapter_protocols";
import { RuleParameterName } from "src/types";
import { TestPathKind } from "src/types";
import type { TypeScriptTypeOperationsContract } from "src/typescript_analysis_protocols";
import type { TypeScriptNodeVerificationRequest } from "src/typescript_analysis_types";
import ts from "typescript";
/** Responsibilities: _type operator classification_, _project type resolution_. **/
export class TypeOperations implements TypeScriptTypeOperationsContract, ASTSourceRuleContract {
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _callables: TypeScriptModuleCallableDeclarationAdapterProtocol;
	private readonly _declarations: TypeScriptModuleDeclarationStructureAdapterProtocol;
	private readonly _members: TypeScriptModuleMemberDeclarationAdapterProtocol;
	private readonly _syntax: TypeScriptModuleSyntaxAdapterProtocol;
	private readonly _type_syntax: TypeScriptTypeSyntaxClassifierAdapterProtocol;
	private readonly _traversal: TypeScriptModuleTraversalAdapterProtocol;
	private readonly _utility_names: Set<string>;
	private readonly _operation_names: Map<ts.SyntaxKind, string>;
	private readonly _operation_cache: WeakMap<ts.Node, string>;
	private readonly _external_ast_protocols: ExternalAstBoundaryStructureAnalysis;
	private readonly _external_ast_delegates: ExternalAstAdapterDelegateAnalysis;

	/** Responsibilities: _TypeScript type operator mapping_. **/
	/** Responsibilities: _type operation reference classification_. **/
	private type_reference_operation(node: ts.TypeReferenceNode): string {
		const name = this._syntax.identifier(node.typeName).visit(
			(identifier) => identifier.text,
			() =>
				this._syntax.qualified_name(node.typeName).visit(
					(qualified_name) => qualified_name.right.text,
					() => "",
				),
		);
		if (this._utility_names.has(name)) {
			return name;
		}
		return "";
	}

	/** Responsibilities: _type parameter reference classification_. **/
	private declaration_type_parameters(declaration: ts.Node): readonly ts.TypeParameterDeclaration[] {
		return this._declarations.class_like(declaration).visit(
			(class_declaration) => class_declaration.typeParameters ?? [],
			() =>
				this._callables.function_like(declaration).visit(
					(callable) => callable.typeParameters ?? [],
					() =>
						this._members.type_alias_declaration(declaration).visit(
							(type_alias) => type_alias.typeParameters ?? [],
							() =>
								this._callables.interface_declaration(declaration).visit(
									(interface_declaration) => interface_declaration.typeParameters ?? [],
									() => this._type_nodes.mapped_type_parameters(declaration),
								),
						),
				),
		);
	}

	/** Responsibilities: _type parameter lexical ownership_. **/
	private is_type_parameter(reference: ts.Identifier): boolean {
		let declaration: ts.Node | undefined = reference.parent;
		while (declaration !== undefined) {
			const source_file = this._syntax.source_file(declaration).visit(
				() => true,
				() => false,
			);
			if (source_file) {
				return false;
			}
			if (this.declaration_type_parameters(declaration).some((parameter) => parameter.name.text === reference.text)) {
				return true;
			}
			declaration = declaration.parent;
		}
		return false;
	}

	/** Responsibilities: _project type reference classification_. **/
	private is_project_type(reference: ts.Identifier, operation: string): boolean {
		if (reference.text === operation) {
			return false;
		}
		if (!/^[A-Z_]/u.test(reference.text)) {
			return false;
		}
		return !this.is_type_parameter(reference);
	}

	/** Responsibilities: _project type reference search_. **/
	private contains_project_type(type_tree: ts.TypeNode, operation: string): boolean {
		let found = false;
		const visit = (child: ts.Node): void => {
			this._syntax.identifier(child).visit(
				(identifier) => {
					if (this.is_project_type(identifier, operation)) {
						found = true;
					}
				},
				() => undefined,
			);
			this._traversal.for_each_child(child, visit);
		};
		this._traversal.for_each_child(type_tree, visit);
		return found;
	}

	/** Responsibilities: _uncached type operation classification_. **/
	private classify_type_operation(type_expression: ts.TypeNode): string {
		const is_referenced_intersection =
			this._type_nodes.is_intersection_type(type_expression) &&
			type_expression.types.every((type) =>
				this._type_syntax.type_reference_node(type).visit(
					() => true,
					() => false,
				),
			);
		if (is_referenced_intersection) {
			return "";
		}
		return this._type_syntax.type_reference_node(type_expression).visit(
			(reference) => this.type_reference_operation(reference),
			() => {
				const operation = this._operation_names.get(type_expression.kind);
				if (operation !== undefined) {
					return operation;
				}
				return this._type_nodes.type_operator_operation(type_expression);
			},
		);
	}

	/** Responsibilities: _type operation classification_. **/
	private type_operation(cached_node: ts.TypeNode): string {
		const cached = this._operation_cache.get(cached_node);
		if (cached !== undefined) {
			return cached;
		}
		const operation = this.classify_type_operation(cached_node);
		this._operation_cache.set(cached_node, operation);
		return operation;
	}

	/** Responsibilities: _external AST boundary_, _delegate protocol operation_. **/
	private external_type_operation(candidate: ts.Node): boolean {
		if (this._external_ast_protocols.api_protocol_member(candidate)) {
			return true;
		}
		if (this._external_ast_protocols.contains_external_alias(candidate)) {
			return true;
		}
		const source_uses_typescript = this._external_ast_protocols.imports_typescript(candidate.getSourceFile());
		return this._external_ast_delegates.external_api_delegate(candidate, source_uses_typescript);
	}

	/** Responsibilities: _type-operation configuration_. **/
	/** Responsibilities: _field initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._callables = ast_adapters.typescript.callable_declaration;
		this._declarations = ast_adapters.typescript.declaration_structure;
		this._members = ast_adapters.typescript.member_declaration;
		this._syntax = ast_adapters.typescript.syntax;
		this._type_syntax = ast_adapters.typescript.type_syntax;
		this._traversal = ast_adapters.typescript.traversal;
		this._operation_cache = new WeakMap<ts.Node, string>();
		this._external_ast_protocols = new ExternalAstBoundaryStructureAnalysis(ast_adapters);
		this._external_ast_delegates = new ExternalAstAdapterDelegateAnalysis(ast_adapters);
		this._utility_names = new Set([
			"Awaited",
			"ConstructorParameters",
			"Exclude",
			"Extract",
			"InstanceType",
			"NonNullable",
			"NoInfer",
			"Omit",
			"OmitThisParameter",
			"Parameters",
			"Partial",
			"Pick",
			"Readonly",
			"Record",
			"Required",
			"ReturnType",
			"ThisParameterType",
			"ThisType",
		]);
		this._operation_names = new Map<ts.SyntaxKind, string>([
			[ts.SyntaxKind.IndexedAccessType, "indexed access"],
			[ts.SyntaxKind.IntersectionType, "intersection type"],
			[ts.SyntaxKind.ConditionalType, "conditional type"],
			[ts.SyntaxKind.MappedType, "mapped type"],
		]);
	}
	/** Responsibilities: _type-operation diagnostic collection_. **/
	public append_node_operation(typed_node: ts.TypeNode, context: RuleContextContract): void {
		if (this.external_type_operation(typed_node)) {
			return;
		}
		const operation = this.type_operation(typed_node);
		if (operation.length === 0) {
			return;
		}
		if (!this.contains_project_type(typed_node, operation)) {
			return;
		}
		context
			.for_node(typed_node)
			.append_parameterized_rule(
				RULE_IDS.typescript_type_operation,
				new RuleParameters(new Map<RuleParameterName, string>([[RuleParameterName.Operation, operation]])),
			);
	}

	/** Responsibilities: _type operation activation_. **/
	public active_for(source_code: string): boolean {
		return source_code.length > 0;
	}

	/** Responsibilities: _type operation dispatch_. **/
	public verify(request: TypeScriptNodeVerificationRequest): void {
		if (request.context.state().source.path_kinds.has(TestPathKind.TypeScriptTestFile)) {
			return;
		}
		if (!this._type_nodes.is_type_node(request.node)) {
			return;
		}
		const type_node = request.node;
		const stage_timer = request.context.state().analysis.stage_timer;
		stage_timer.measure(`rule.${RULE_IDS.typescript_type_operation}`, () =>
			this.append_node_operation(type_node, request.context),
		);
	}
}
