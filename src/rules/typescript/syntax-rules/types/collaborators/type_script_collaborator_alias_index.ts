import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type {
	TypeScriptCreationAlias,
	TypeScriptCreationAliasIndex,
	TypeScriptNameMap,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptCollaboratorImportIndexContract } from "src/rules/typescript_syntax_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _typed collaborator alias indexing_, _typed contract resolution_. **/
export class TypeScriptCollaboratorAliasIndex {
	private readonly _owner: ts.MethodDeclaration;
	private readonly _contracts: TypeScriptNameMap;
	private readonly _aliases: TypeScriptCreationAliasIndex;
	private readonly _imports: TypeScriptCollaboratorImportIndexContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _semantics: TypeScriptCompilerSemanticsAdapterProtocol;

	/** Responsibilities: _nested callable boundary_. **/
	private nested_callable(scope_candidate: ts.Node): boolean {
		if (scope_candidate === this._owner) {
			return false;
		}
		return this._callables.is_function_like(scope_candidate);
	}

	/** Responsibilities: _typed collaborator alias registration_. **/
	private append_variable_alias(alias_candidate: ts.VariableDeclaration): void {
		if (!this._expression_shape.is_identifier(alias_candidate.name)) {
			return;
		}
		const initializer = alias_candidate.initializer;
		if (initializer === undefined) {
			return;
		}
		if (!this._expression_shape.is_new_expression(initializer)) {
			return;
		}
		const annotation = alias_candidate.type;
		if (annotation === undefined) {
			return;
		}
		this.append_contract_alias(alias_candidate.name.text, initializer, annotation);
	}

	/** Responsibilities: _typed collaborator alias registration_. **/
	private append_contract_alias(alias_name: string, initializer: ts.NewExpression, annotation: ts.TypeNode): void {
		const contract = this.contract_for_annotation(annotation);
		if (contract.length === 0) {
			return;
		}
		const methods = this._contracts.get(contract);
		if (methods === undefined) {
			return;
		}
		const alias: TypeScriptCreationAlias = { creation: initializer, methods };
		this._aliases.set(alias_name, alias);
	}

	/** Responsibilities: _collaborator variable alias collection_. **/
	private append_alias(alias_candidate: ts.Node): void {
		if (this._members.is_variable_declaration(alias_candidate)) {
			this.append_variable_alias(alias_candidate);
		}
	}

	/** Responsibilities: _local assignment invalidation_. **/
	private append_reassignment(assignment_candidate: ts.Node, reassigned: Set<string>): void {
		if (!this._expression_shape.is_binary_expression(assignment_candidate)) {
			return;
		}
		if (!this._expression_shape.is_identifier(assignment_candidate.left)) {
			return;
		}
		if (this._semantics.simple_assignment_operator(assignment_candidate.operatorToken)) {
			reassigned.add(assignment_candidate.left.text);
		}
	}

	/** Responsibilities: _callable alias index population_. **/
	private append_aliases(): void {
		const reassigned = new Set<string>();
		const collect = (node: ts.Node): void => {
			if (this.nested_callable(node)) {
				return;
			}
			this.append_reassignment(node, reassigned);
			this.append_alias(node);
			node.forEachChild(collect);
		};
		if (this._owner.body !== undefined) {
			collect(this._owner.body);
		}
		for (const name of reassigned) {
			this._aliases.delete(name);
		}
	}

	/** Responsibilities: _contract method invocation matching_. **/
	private matches_call(call_candidate: ts.Node, expected_creation: ts.NewExpression): boolean {
		if (!this._expression_shape.is_call_expression(call_candidate)) {
			return false;
		}
		return this.matches_creation_method(call_candidate, expected_creation);
	}

	/** Responsibilities: _creation alias method matching_. **/
	private matches_creation_method(call_candidate: ts.CallExpression, expected_creation: ts.NewExpression): boolean {
		if (!this._expression_shape.is_property_access(call_candidate.expression)) {
			return false;
		}
		const receiver = call_candidate.expression.expression;
		if (!this._expression_shape.is_identifier(receiver)) {
			return false;
		}
		const alias = this._aliases.get(receiver.text);
		if (alias === undefined) {
			return false;
		}
		if (alias.creation !== expected_creation) {
			return false;
		}
		return alias.methods.has(call_candidate.expression.name.text);
	}

	/** Responsibilities: _alias index initialization_. **/
	public constructor(
		owner: ts.MethodDeclaration,
		contracts: TypeScriptNameMap,
		imports: TypeScriptCollaboratorImportIndexContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._owner = owner;
		this._contracts = contracts;
		this._imports = imports;
		this._aliases = new Map();
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._semantics = ast_adapters.compiler.compiler_semantics;
	}

	/** Responsibilities: _typed collaborator contract lookup_. **/
	public contract_for_annotation(annotation: ts.TypeNode): string {
		if (!this._type_nodes.is_type_reference(annotation)) {
			return "";
		}
		if (!this._expression_shape.is_identifier(annotation.typeName)) {
			return "";
		}
		return this._imports.contract(annotation.typeName.text);
	}

	/** Responsibilities: _typed alias index preparation_. **/
	public prepare(): TypeScriptCreationAliasIndex {
		this._aliases.clear();
		this.append_aliases();
		return this._aliases;
	}

	/** Responsibilities: _contract method invocation_. **/
	public uses(creation: ts.NewExpression): boolean {
		let found = false;
		const visit = (node: ts.Node): void => {
			if (found || this.nested_callable(node)) {
				return;
			}
			if (this.matches_call(node, creation)) {
				found = true;
				return;
			}
			node.forEachChild(visit);
		};
		if (this._owner.body !== undefined) {
			visit(this._owner.body);
		}
		return found;
	}
}
