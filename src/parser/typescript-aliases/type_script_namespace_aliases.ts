import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptNamespaceAliasesContract } from "src/typescript_runtime_protocols";
import ts from "typescript";

/** Responsibilities: _namespace import collection_, _qualified target resolution_. **/
export class TypeScriptNamespaceAliases implements TypeScriptNamespaceAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _function_like_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _element namespace member names_. **/
	private element_access_target(expression: ts.ElementAccessExpression): string {
		const member = expression.argumentExpression;
		if (member === undefined) {
			return "";
		}
		const string_literal = member.kind === ts.SyntaxKind.StringLiteral;
		const template_literal = member.kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral;
		if (!string_literal && !template_literal) {
			return "";
		}
		return this._expression_names.static_property_name(member);
	}

	/** Responsibilities: _qualified namespace target names_. **/
	private member_target(expression: ts.Node): string {
		return this._typescript.expression_shape.property_access_expression(expression).visit(
			(property) => this._expression_names.static_property_name(property.name),
			() =>
				this._typescript.expression_construction.element_access_expression(expression).visit(
					(element) => this.element_access_target(element),
					() => "",
				),
		);
	}

	/** Responsibilities: _namespace alias declarations_. **/
	private variable_declarations(): readonly ts.Node[] {
		const declarations: ts.Node[] = [];
		const visit = (node: ts.Node): void => {
			const function_like = this._function_like_kinds.has(node.kind);
			const class_like = node.kind === ts.SyntaxKind.ClassDeclaration || node.kind === ts.SyntaxKind.ClassExpression;
			if (function_like || class_like) {
				return;
			}
			if (node.kind === ts.SyntaxKind.VariableDeclaration) {
				declarations.push(node);
				return;
			}
			node.forEachChild(visit);
		};
		for (const statement of this._source_file.statements) {
			visit(statement);
		}
		return declarations;
	}

	/** Responsibilities: _namespace alias name propagation_. **/
	private append_variable_alias(names: Set<string>, declaration: ts.Node): boolean {
		return this._typescript.member_declaration.variable_declaration(declaration).visit(
			(variable) => {
				const initializer_expression = variable.initializer;
				if (initializer_expression === undefined) {
					return false;
				}
				return this._typescript.syntax.identifier(variable.name).visit(
					(alias) => {
						const initializer = this._expression_names.unwrap_transparent_expression(initializer_expression);
						return this._typescript.syntax.identifier(initializer).visit(
							(target) =>
								this.append_alias(
									names,
									this._expression_names.static_property_name(alias),
									this._expression_names.static_property_name(target),
								),
							() => false,
						);
					},
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _namespace alias registration_. **/
	private append_alias(names: Set<string>, alias_name: string, target_name: string): boolean {
		if (!names.has(target_name) || names.has(alias_name)) {
			return false;
		}
		names.add(alias_name);
		return true;
	}

	/** Responsibilities: _namespace import bindings_. **/
	private imported_names(): Set<string> {
		const names = new Set<string>();
		for (const statement of this._source_file.statements) {
			this._typescript.module_import.import_declaration(statement).visit(
				(declaration) => {
					const import_clause = declaration.importClause;
					if (import_clause === undefined || import_clause.namedBindings === undefined) {
						return;
					}
					this._typescript.module_import.namespace_import(import_clause.namedBindings).visit(
						(bindings) => {
							names.add(this._expression_names.static_property_name(bindings.name));
						},
						() => undefined,
					);
				},
				() => undefined,
			);
		}
		return names;
	}

	/** Responsibilities: _namespace receiver target resolution_. **/
	private target_for_receiver(receiver: ts.Expression, expression: ts.Node): string {
		return this._typescript.syntax.identifier(receiver).visit(
			(identifier) => {
				const receiver_name = this._expression_names.static_property_name(identifier);
				if (!this.names().has(receiver_name)) {
					return "";
				}
				return this.member_target(expression);
			},
			() => "",
		);
	}

	/** Responsibilities: _namespace import dependencies_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._source_file = source_file;
		this._typescript = typescript;
		this._function_like_kinds = new Set([
			ts.SyntaxKind.MethodSignature,
			ts.SyntaxKind.CallSignature,
			ts.SyntaxKind.JSDocSignature,
			ts.SyntaxKind.ConstructSignature,
			ts.SyntaxKind.IndexSignature,
			ts.SyntaxKind.FunctionType,
			ts.SyntaxKind.JSDocFunctionType,
			ts.SyntaxKind.ConstructorType,
			ts.SyntaxKind.FunctionDeclaration,
			ts.SyntaxKind.MethodDeclaration,
			ts.SyntaxKind.Constructor,
			ts.SyntaxKind.GetAccessor,
			ts.SyntaxKind.SetAccessor,
			ts.SyntaxKind.FunctionExpression,
			ts.SyntaxKind.ArrowFunction,
		]);
	}

	/** Responsibilities: _namespace import alias collection_. **/
	public names(): ReadonlySet<string> {
		const names = this.imported_names();
		const declarations = this.variable_declarations();
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of declarations) {
				if (this.append_variable_alias(names, declaration)) {
					changed = true;
				}
			}
		}
		return names;
	}

	/** Responsibilities: _namespace member target resolution_. **/
	public target(initializer: ts.Expression): string {
		const expression = this._expression_names.unwrap_transparent_expression(initializer);
		return this._typescript.expression_shape.property_access_expression(expression).visit(
			(property) => this.target_for_receiver(property.expression, property),
			() =>
				this._typescript.expression_construction.element_access_expression(expression).visit(
					(element) => this.target_for_receiver(element.expression, element),
					() => "",
				),
		);
	}
}
