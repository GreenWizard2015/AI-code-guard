import type { CallableObjectSourceVisitor } from "src/analysis_types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptFactoryObjectSourcesContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _object source registration_, _source alias traversal_. **/
export class TypeScriptFactoryObjectSources implements TypeScriptFactoryObjectSourcesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _source_file: ts.SourceFile;
	private readonly _sources: Map<string, ts.ObjectLiteralExpression>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _module variable collection_. **/
	private collection_boundary(boundary_node: ts.Node): boolean {
		const is_function = this._typescript.callable_declaration.function_like(boundary_node).visit(
			() => true,
			() => false,
		);
		if (is_function) {
			return true;
		}
		return this._typescript.declaration_structure.class_like(boundary_node).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _variable declaration collection_. **/
	private append_variable_declaration(candidate_declaration: ts.Node, declarations: ts.VariableDeclaration[]): boolean {
		const declaration = this._typescript.member_declaration.variable_declaration(candidate_declaration).visit(
			(value) => value,
			() => undefined,
		);
		if (declaration === undefined) {
			return false;
		}
		declarations.push(declaration);
		return true;
	}

	/** Responsibilities: _module variable traversal_. **/
	private append_variable_declarations(current_node: ts.Node, declarations: ts.VariableDeclaration[]): void {
		if (this.collection_boundary(current_node) || this.append_variable_declaration(current_node, declarations)) {
			return;
		}
		this._typescript.traversal.for_each_child(current_node, (child) =>
			this.append_variable_declarations(child, declarations),
		);
	}

	/** Responsibilities: _module variable collection_. **/
	private variable_declarations(): readonly ts.VariableDeclaration[] {
		const declarations: ts.VariableDeclaration[] = [];
		this.append_variable_declarations(this._source_file, declarations);
		return declarations;
	}

	/** Responsibilities: _object source registration_. **/
	private append_literal(name: string, source: ts.ObjectLiteralExpression): boolean {
		if (this._sources.has(name)) {
			return false;
		}
		this._sources.set(name, source);
		return true;
	}

	/** Responsibilities: _object source alias_. **/
	private append_alias(name: string, alias: string): boolean {
		if (this._sources.has(name)) {
			return false;
		}
		const source = this._sources.get(alias);
		if (source === undefined) {
			return false;
		}
		this._sources.set(name, source);
		return true;
	}

	/** Responsibilities: _object source declaration_. **/
	private append_declaration(declaration: ts.VariableDeclaration): boolean {
		if (declaration.initializer === undefined) {
			return false;
		}
		const initializer = this._expression_names.unwrap_transparent_expression(declaration.initializer);
		return this._typescript.syntax.identifier(declaration.name).visit(
			(name) =>
				this._typescript.expression_shape.object_literal_expression(initializer).visit(
					(object_literal) => this.append_literal(name.text, object_literal),
					() =>
						this._typescript.syntax.identifier(initializer).visit(
							(alias) => this.append_alias(name.text, alias.text),
							() => false,
						),
				),
			() => false,
		);
	}

	/** Responsibilities: _registry state_. **/
	public constructor(
		source_file: ts.SourceFile,
		expression_names: ExpressionNamesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._sources = new Map<string, ts.ObjectLiteralExpression>();
		this._source_file = source_file;
		this._typescript = typescript;
	}

	/** Responsibilities: _object source registration_. **/
	public register(): void {
		let changed = true;
		while (changed) {
			changed = false;
			for (const declaration of this.variable_declarations()) {
				if (this.append_declaration(declaration)) {
					changed = true;
				}
			}
		}
	}

	/** Responsibilities: _object source values_. **/
	public values(): Map<string, ts.ObjectLiteralExpression> {
		this.register();
		return this._sources;
	}

	/** Responsibilities: _object source dispatch_. **/
	public append(expression: ts.Expression, visitor: CallableObjectSourceVisitor): void {
		this.register();
		const source = this._expression_names.unwrap_transparent_expression(expression);
		this._typescript.expression_shape.object_literal_expression(source).visit(
			(object_literal) => visitor(object_literal),
			() =>
				this._typescript.syntax.identifier(source).visit(
					(identifier) => {
						const object_source = this._sources.get(identifier.text);
						if (object_source !== undefined) {
							visitor(object_source);
						}
					},
					() => undefined,
				),
		);
	}
}
