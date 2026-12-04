import type { StringReadonlySetMap } from "src/analysis_types";
import type { TypeScriptConstructorDependenciesContract } from "src/contracts/protocols/composition_protocols";
import type { ConstructorAssignmentScope } from "src/linting/composition/types";
import ts from "typescript";

/** Responsibilities: _constructor assignment traversal_, _construction expression discovery_. **/
export class TypeScriptConstructorDependencies implements TypeScriptConstructorDependenciesContract {
	private readonly _expression_cache: WeakMap<ts.Node, string[]>;
	private readonly _known_classes: ReadonlySet<string>;

	/** Responsibilities: _construction expression name_. **/
	private construction_name(expression: ts.Expression): string {
		if (ts.isIdentifier(expression)) {
			return expression.text;
		}
		if (ts.isPropertyAccessExpression(expression) && ts.isIdentifier(expression.expression)) {
			return `${expression.expression.text}.${expression.name.text}`;
		}
		return "";
	}

	/** Responsibilities: _single subtree construction traversal_. **/
	private collect_node(expression_node: ts.Node, expression_names: string[]): void {
		if (ts.isNewExpression(expression_node)) {
			const name = this.construction_name(expression_node.expression);
			if (name.length > 0) {
				expression_names.push(name);
			}
		}
		expression_node.forEachChild((child) => this.collect_node(child, expression_names));
	}

	/** Responsibilities: _known construction dependency check_. **/
	private known_class_dependency(name: string): boolean {
		if (this._known_classes.has(name)) {
			return true;
		}
		const separator = name.indexOf(".");
		if (separator <= 0) {
			return false;
		}
		return this._known_classes.has(name.slice(0, separator));
	}

	/** Responsibilities: _typed field registration_. **/
	private append_field(fields: StringReadonlySetMap, member: ts.PropertyDeclaration): void {
		if (member.initializer !== undefined || !ts.isIdentifier(member.name)) {
			return;
		}
		const names = new Set<string>();
		if (member.type !== undefined && ts.isTypeReferenceNode(member.type)) {
			const name = member.type.typeName;
			if (ts.isIdentifier(name)) {
				names.add(name.text);
			} else if (ts.isQualifiedName(name) && ts.isIdentifier(name.left)) {
				names.add(`${name.left.text}.${name.right.text}`);
			}
		}
		fields.set(member.name.text, names);
	}

	/** Responsibilities: _uninitialized typed fields_. **/
	private uninitialized_fields(owner: ts.ClassLikeDeclaration): StringReadonlySetMap {
		const fields: StringReadonlySetMap = new Map();
		for (const member of owner.members) {
			if (ts.isPropertyDeclaration(member)) {
				this.append_field(fields, member);
			}
		}
		return fields;
	}

	/** Responsibilities: _assigned constructor field_. **/
	private assigned_field_name(assignment: ts.BinaryExpression): string {
		if (assignment.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
			return "";
		}
		if (!ts.isPropertyAccessExpression(assignment.left)) {
			return "";
		}
		const assigned_on_this = assignment.left.expression.kind === ts.SyntaxKind.ThisKeyword;
		if (!assigned_on_this) {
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
		if (ts.isIdentifier(assignment.right)) {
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
		if (!ts.isIdentifier(declaration.name) || declaration.initializer === undefined) {
			return;
		}
		let constructions = this.collect_new_expressions(declaration.initializer);
		if (ts.isIdentifier(declaration.initializer)) {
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
		if (ts.isBlock(candidate)) {
			return this.block_dependencies(candidate, traversal_scope);
		}
		if (ts.isVariableDeclaration(candidate)) {
			this.remember_construction(candidate, traversal_scope);
		}
		let dependencies: string[] = [];
		if (ts.isBinaryExpression(candidate)) {
			dependencies = this.assignment_dependencies_for(candidate, traversal_scope);
		}
		dependencies.push(...this.child_dependencies(candidate, traversal_scope));
		return dependencies;
	}

	/** Responsibilities: _assignment analysis initialization_. **/
	public constructor(known_classes: ReadonlySet<string>) {
		this._expression_cache = new WeakMap<ts.Node, string[]>();
		this._known_classes = known_classes;
	}

	/** Responsibilities: _cached constructor expression collection_. **/
	public collect_new_expressions(expression_root: ts.Node): string[] {
		const cached = this._expression_cache.get(expression_root);
		if (cached !== undefined) {
			return cached;
		}
		const expression_names: string[] = [];
		this.collect_node(expression_root, expression_names);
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
			if (ts.isConstructorDeclaration(member) && member.body !== undefined) {
				dependencies.push(...this.assignment_dependencies(member.body, scope));
			}
		}
		return dependencies.filter((dependency) => this.known_class_dependency(dependency));
	}
}
