import { AstResponsibilityTarget } from "src/types";
import { MODULE_INTERFACE_KIND } from "src/constants";
import { CONSTRUCTOR_NAME, METRIC_KIND_FUNCTION } from "src/constants";
import type { AstResponsibilityKind } from "src/types";
import { RESPONSIBILITY_CONTAINER_KIND } from "src/model/types";
import type { ResponsibilityContainer } from "src/model/types";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstMetadataAdapterProtocol,
	TypeScriptAstTraversalAdapterProtocol,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptResponsibilityTargetsContract } from "src/typescript_analysis_protocols";
import ts from "typescript";

/** Responsibilities: _responsibility documentation extraction_, _AST target collection_. **/
export class TypeScriptResponsibilityTargets implements TypeScriptResponsibilityTargetsContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _root_container: ResponsibilityContainer;
	private readonly _method_kinds: Set<ts.SyntaxKind>;
	private readonly _metadata_adapter: TypeScriptAstMetadataAdapterProtocol;
	private readonly _traversal: TypeScriptAstTraversalAdapterProtocol;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _named: TypeScriptAstNamedDeclarationAdapterProtocol;

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private target(kind: AstResponsibilityKind, name: string, target_node: ts.Node): AstResponsibilityTarget {
		return {
			kind,
			name,
			line: this._source_file.getLineAndCharacterOfPosition(target_node.getStart(this._source_file)).line,
			documentation: this._metadata_adapter.documentation_text(target_node, this._source_file),
		};
	}

	/** Responsibilities: _declaration names identification_. **/
	private declaration_name(node: ts.NamedDeclaration): string {
		if (node.name === undefined) {
			return "";
		}
		return node.name.getText(this._source_file);
	}

	/** Responsibilities: _declaration names identification_. **/
	private method_name(method_member: ts.Node): string {
		if (this._callables.is_constructor_declaration(method_member)) {
			return CONSTRUCTOR_NAME;
		}
		if (this._callables.is_method_declaration(method_member)) {
			return this.declaration_name(method_member);
		}
		if (this._callables.is_get_accessor(method_member)) {
			return this.declaration_name(method_member);
		}
		if (this._callables.is_set_accessor(method_member)) {
			return this.declaration_name(method_member);
		}
		if (this._members.is_method_signature(method_member)) {
			return this.declaration_name(method_member);
		}
		return "";
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private append_method(
		method_targets: AstResponsibilityTarget[],
		method_candidate: ts.Node,
		container: ResponsibilityContainer,
	): void {
		if (container.kind === RESPONSIBILITY_CONTAINER_KIND.Interface) {
			if (this._members.is_method_signature(method_candidate)) {
				return;
			}
		}
		const name = this.method_name(method_candidate);
		if (!name) {
			return;
		}
		method_targets.push(this.target("method", name, method_candidate));
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private append_class(class_declaration: ts.ClassDeclaration, class_targets: AstResponsibilityTarget[]): boolean {
		if (class_declaration.name === undefined) {
			return true;
		}
		const current: ResponsibilityContainer = {
			kind: RESPONSIBILITY_CONTAINER_KIND.Class,
			line: this._source_file.getLineAndCharacterOfPosition(class_declaration.getStart(this._source_file)).line,
		};
		class_targets.push(this.target("class", class_declaration.name.text, class_declaration));
		for (const member of class_declaration.members) {
			this.visit(member, class_targets, current);
		}
		return true;
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private append_interface(
		interface_declaration: ts.InterfaceDeclaration,
		interface_targets: AstResponsibilityTarget[],
	): boolean {
		const current: ResponsibilityContainer = {
			kind: RESPONSIBILITY_CONTAINER_KIND.Interface,
			line: this._source_file.getLineAndCharacterOfPosition(interface_declaration.getStart(this._source_file)).line,
		};
		interface_targets.push(this.target(MODULE_INTERFACE_KIND, interface_declaration.name.text, interface_declaration));
		for (const member of interface_declaration.members) {
			this.visit(member, interface_targets, current);
		}
		return true;
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private append_function(
		function_declaration: ts.FunctionDeclaration,
		function_targets: AstResponsibilityTarget[],
	): boolean {
		if (function_declaration.name !== undefined) {
			function_targets.push(this.target(METRIC_KIND_FUNCTION, function_declaration.name.text, function_declaration));
		}
		return true;
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private append_variable(
		variable_declaration: ts.VariableDeclaration,
		variable_targets: AstResponsibilityTarget[],
	): boolean {
		if (variable_declaration.initializer === undefined) {
			return true;
		}
		if (this._callables.is_arrow_function(variable_declaration.initializer)) {
			variable_targets.push(
				this.target(METRIC_KIND_FUNCTION, variable_declaration.name.getText(this._source_file), variable_declaration),
			);
			return true;
		}
		if (this._callables.is_function_expression(variable_declaration.initializer)) {
			variable_targets.push(
				this.target(METRIC_KIND_FUNCTION, variable_declaration.name.getText(this._source_file), variable_declaration),
			);
		}
		return true;
	}

	/** Responsibilities: _TypeScript declarations classification_. **/
	private append_declaration(declaration_candidate: ts.Node, declaration_targets: AstResponsibilityTarget[]): boolean {
		if (this._callables.is_class_declaration(declaration_candidate)) {
			return this.append_class(declaration_candidate, declaration_targets);
		}
		if (this._named.is_interface_declaration(declaration_candidate)) {
			return this.append_interface(declaration_candidate, declaration_targets);
		}
		if (this._named.is_type_alias(declaration_candidate)) {
			return true;
		}
		if (this._callables.is_function_declaration(declaration_candidate)) {
			return this.append_function(declaration_candidate, declaration_targets);
		}
		if (this._members.is_variable_declaration(declaration_candidate)) {
			return this.append_variable(declaration_candidate, declaration_targets);
		}
		return false;
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	private visit(
		visited_node: ts.Node,
		traversal_targets: AstResponsibilityTarget[],
		container: ResponsibilityContainer,
	): void {
		if (container.kind !== RESPONSIBILITY_CONTAINER_KIND.Root && this._method_kinds.has(visited_node.kind)) {
			this.append_method(traversal_targets, visited_node, container);
			return;
		}
		if (this.append_declaration(visited_node, traversal_targets)) {
			return;
		}
		this._traversal.for_each_child(visited_node, (child) =>
			this.visit(child, traversal_targets, this._root_container),
		);
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._root_container = { kind: RESPONSIBILITY_CONTAINER_KIND.Root, line: 0 };
		this._method_kinds = new Set([
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.MethodSignature,
		]);
		this._source_file = source_file;
		this._metadata_adapter = ast_adapters.source_inspection.metadata;
		this._traversal = ast_adapters.compiler.traversal;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._named = ast_adapters.declarations.named;
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	public collect(): AstResponsibilityTarget[] {
		return this.collect_nodes(this._source_file.statements);
	}

	/** Responsibilities: _TypeScript responsibility targets collection_. **/
	public collect_nodes(nodes: readonly ts.Node[]): AstResponsibilityTarget[] {
		const targets: AstResponsibilityTarget[] = [];
		for (const node of nodes) {
			this.visit(node, targets, this._root_container);
		}
		return targets;
	}
}
