import type { StringReadonlySetMap } from "src/analysis_types";
import type { TypeScriptConstructorDependenciesContract } from "src/contracts/protocols/composition_protocols";
import type { ConstructorAssignmentScope } from "src/linting/composition/types";
import type { TypeScriptAstTypeNodeAdapterProtocol } from "src/project_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptAstLoopStatementAdapterProtocol } from "src/type_script_ast_statement_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _construction expression caching_, _constructor dependency analysis_. **/
export class TypeScriptConstructorDependencies implements TypeScriptConstructorDependenciesContract {
	private readonly _expression_cache: WeakMap<ts.Node, string[]>;
	private readonly _known_classes: ReadonlySet<string>;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _type_nodes: TypeScriptAstTypeNodeAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _loop_statements: TypeScriptAstLoopStatementAdapterProtocol;

	/** Responsibilities: _constructor expression names_. **/
	private construction_name(expression: ts.Expression): string {
		if (this._expression_shape.is_identifier(expression)) {
			return expression.text;
		}
		if (!this._expression_shape.is_property_access(expression)) {
			return "";
		}
		if (!this._expression_shape.is_identifier(expression.expression)) {
			return "";
		}
		return `${expression.expression.text}.${expression.name.text}`;
	}

	/** Responsibilities: _construction expression traversal_. **/
	private append_construction_names(expression_node: ts.Node, expression_names: string[]): void {
		if (this._expression_shape.is_new_expression(expression_node)) {
			const name = this.construction_name(expression_node.expression);
			if (name.length > 0) {
				expression_names.push(name);
			}
		}
		expression_node.forEachChild((child) => this.append_construction_names(child, expression_names));
	}

	/** Responsibilities: _constructor field type names_. **/
	private field_type_names(member: ts.PropertyDeclaration): ReadonlySet<string> {
		const names = new Set<string>();
		if (member.type === undefined || !this._type_nodes.is_type_reference(member.type)) {
			return names;
		}
		const name = member.type.typeName;
		if (this._expression_shape.is_identifier(name)) {
			names.add(name.text);
			return names;
		}
		if (this._type_nodes.is_qualified_name(name) && this._expression_shape.is_identifier(name.left)) {
			names.add(`${name.left.text}.${name.right.text}`);
		}
		return names;
	}

	/** Responsibilities: _uninitialized constructor field registration_. **/
	private append_field(fields: StringReadonlySetMap, member: ts.PropertyDeclaration): void {
		if (member.initializer !== undefined || !this._expression_shape.is_identifier(member.name)) {
			return;
		}
		fields.set(member.name.text, this.field_type_names(member));
	}

	/** Responsibilities: _uninitialized constructor fields_. **/
	private uninitialized_fields(owner: ts.ClassLikeDeclaration): StringReadonlySetMap {
		const fields: StringReadonlySetMap = new Map();
		for (const member of owner.members) {
			if (this._member_declarations.is_property_declaration(member)) {
				this.append_field(fields, member);
			}
		}
		return fields;
	}

	/** Responsibilities: _assigned constructor field name_. **/
	private assigned_field_name(assignment: ts.BinaryExpression): string {
		if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return "";
		}
		if (!this._expression_shape.is_property_access(assignment.left)) {
			return "";
		}
		if (assignment.left.expression.kind !== ts.SyntaxKind.ThisKeyword) {
			return "";
		}
		return assignment.left.name.text;
	}

	/** Responsibilities: _field assignment dependencies_. **/
	private assignment_dependencies_for(
		assignment: ts.BinaryExpression,
		assignment_scope: ConstructorAssignmentScope,
	): string[] {
		const dependencies: string[] = [];
		const field_types = assignment_scope.fields.get(this.assigned_field_name(assignment));
		if (field_types === undefined) {
			return dependencies;
		}
		let constructions = this.collect_new_expressions(assignment.right);
		if (this._expression_shape.is_identifier(assignment.right)) {
			constructions = [...(assignment_scope.construction_bindings.get(assignment.right.text) ?? [])];
		}
		for (const dependency of constructions) {
			if (field_types.has(dependency)) {
				dependencies.push(dependency);
			}
		}
		return dependencies;
	}

	/** Responsibilities: _local construction binding_. **/
	private remember_construction(
		declaration: ts.VariableDeclaration,
		declaration_scope: ConstructorAssignmentScope,
	): void {
		if (!this._expression_shape.is_identifier(declaration.name) || declaration.initializer === undefined) {
			return;
		}
		let constructions = this.collect_new_expressions(declaration.initializer);
		if (this._expression_shape.is_identifier(declaration.initializer)) {
			constructions = [...(declaration_scope.construction_bindings.get(declaration.initializer.text) ?? [])];
		}
		if (constructions.length > 0) {
			declaration_scope.construction_bindings.set(declaration.name.text, constructions);
			return;
		}
		declaration_scope.construction_bindings.delete(declaration.name.text);
	}

	/** Responsibilities: _block-local assignment traversal_. **/
	private block_dependencies(block: ts.Block, parent_scope: ConstructorAssignmentScope): string[] {
		const block_scope: ConstructorAssignmentScope = {
			fields: parent_scope.fields,
			construction_bindings: new Map(parent_scope.construction_bindings),
		};
		const dependencies: string[] = [];
		for (const statement of block.statements) {
			dependencies.push(...this.assignment_dependencies(statement, block_scope));
		}
		return dependencies;
	}

	/** Responsibilities: _nested assignment traversal_. **/
	private child_dependencies(parent: ts.Node, child_scope: ConstructorAssignmentScope): string[] {
		const dependencies: string[] = [];
		parent.forEachChild((child) => dependencies.push(...this.assignment_dependencies(child, child_scope)));
		return dependencies;
	}

	/** Responsibilities: _constructor assignment traversal_. **/
	private assignment_dependencies(candidate: ts.Node, traversal_scope: ConstructorAssignmentScope): string[] {
		if (this._loop_statements.is_block(candidate)) {
			return this.block_dependencies(candidate, traversal_scope);
		}
		if (this._member_declarations.is_variable_declaration(candidate)) {
			this.remember_construction(candidate, traversal_scope);
		}
		let dependencies: string[] = [];
		if (this._expression_shape.is_binary_expression(candidate)) {
			dependencies = this.assignment_dependencies_for(candidate, traversal_scope);
		}
		dependencies.push(...this.child_dependencies(candidate, traversal_scope));
		return dependencies;
	}

	/** Responsibilities: _known class dependency lookup_. **/
	private known_class_dependency(name: string): boolean {
		if (this._known_classes.has(name)) {
			return true;
		}
		const separator = name.indexOf(".");
		return separator > 0 && this._known_classes.has(name.slice(0, separator));
	}

	/** Responsibilities: _constructor dependency analysis setup_. **/
	public constructor(known_classes: ReadonlySet<string>, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._expression_cache = new WeakMap<ts.Node, string[]>();
		this._known_classes = known_classes;
		this._expression_shape = ast_adapters.expressions.shape;
		this._type_nodes = ast_adapters.module_analysis.type_nodes;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._member_declarations = ast_adapters.declarations.members;
		this._loop_statements = ast_adapters.statements.loops;
	}

	/** Responsibilities: _cached construction expression collection_. **/
	public collect_new_expressions(expression_root: ts.Node): string[] {
		const cached = this._expression_cache.get(expression_root);
		if (cached !== undefined) {
			return cached;
		}
		const expression_names: string[] = [];
		this.append_construction_names(expression_root, expression_names);
		this._expression_cache.set(expression_root, expression_names);
		return expression_names;
	}

	/** Responsibilities: _constructor-owned dependency collection_. **/
	public constructor_dependencies(owner: ts.ClassLikeDeclaration): string[] {
		const scope: ConstructorAssignmentScope = {
			fields: this.uninitialized_fields(owner),
			construction_bindings: new Map<string, readonly string[]>(),
		};
		const dependencies: string[] = [];
		for (const member of owner.members) {
			if (!this._callable_declarations.is_constructor_declaration(member) || member.body === undefined) {
				continue;
			}
			dependencies.push(...this.assignment_dependencies(member.body, scope));
		}
		return dependencies.filter((dependency) => this.known_class_dependency(dependency));
	}
}
