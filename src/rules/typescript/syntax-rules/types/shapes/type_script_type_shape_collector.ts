import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { NamedShape } from "src/types";
import ts from "typescript";

/** Responsibilities: _TypeScript type shape extraction_, _source file ownership_. **/
export class TypeScriptTypeShapeCollector {
	private readonly _source_file: ts.SourceFile;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _declaration members_. **/
	private members(declaration: ts.TypeAliasDeclaration): readonly ts.TypeElement[] {
		return this._typescript.type_syntax.type_literal_node(declaration.type).visit<readonly ts.TypeElement[]>(
			(type_literal) => type_literal.members,
			() => [],
		);
	}

	/** Responsibilities: _property field shapes_. **/
	private fields(members: readonly ts.TypeElement[]): string[] {
		return members
			.map((member) =>
				this._typescript.member_declaration.property_signature(member).visit(
					(property) => {
						if (property.name === undefined) {
							return "";
						}
						let type = "";
						if (property.type !== undefined) {
							type = property.type.getText(this._source_file);
						}
						const optional = property.questionToken === undefined ? "" : "?";
						const modifiers = property.modifiers;
						let readonly = "";
						if (
							modifiers !== undefined &&
							modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ReadonlyKeyword)
						) {
							readonly = "readonly ";
						}
						return `${readonly}${property.name.getText(this._source_file)}${optional}:${type}`;
					},
					() => "",
				),
			)
			.filter((field) => field !== "");
	}

	/** Responsibilities: _interface base names_. **/
	private base_names(statement: ts.InterfaceDeclaration): string[] {
		if (statement.heritageClauses === undefined) {
			return [];
		}
		return statement.heritageClauses
			.filter((clause) => clause.token === ts.SyntaxKind.ExtendsKeyword)
			.flatMap((clause) => clause.types.map((type) => type.getText(this._source_file)));
	}

	/** Responsibilities: _interface named shape construction_. **/
	private interface_shape(declaration: ts.InterfaceDeclaration): readonly NamedShape[] {
		if (declaration.members.length === 0) {
			return [];
		}
		const line = this._source_file.getLineAndCharacterOfPosition(declaration.getStart(this._source_file)).line + 1;
		return [
			{
				name: declaration.name.text,
				line,
				fields: this.fields(declaration.members),
				base_names: this.base_names(declaration),
			},
		];
	}

	/** Responsibilities: _type alias structure_. **/
	private type_alias_shape(declaration: ts.TypeAliasDeclaration): readonly NamedShape[] {
		const members = this.members(declaration);
		if (members.length === 0) {
			return [];
		}
		const line = this._source_file.getLineAndCharacterOfPosition(declaration.getStart(this._source_file)).line + 1;
		return [{ name: declaration.name.text, line, fields: this.fields(members), base_names: [] }];
	}

	/** Responsibilities: _source file ownership_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._typescript = typescript;
	}

	/** Responsibilities: _declaration shape extraction_. **/
	public collect_type(declaration: ts.Node): readonly NamedShape[] {
		return this._typescript.declaration_structure.interface_declaration(declaration).visit(
			(declaration) => this.interface_shape(declaration),
			() =>
				this._typescript.member_declaration.type_alias_declaration(declaration).visit(
					(type_alias_declaration) => this.type_alias_shape(type_alias_declaration),
					() => [],
				),
		);
	}

	/** Responsibilities: _type shape traversal_. **/
	public collect(): NamedShape[] {
		const shapes: NamedShape[] = [];
		const visit = (declaration: ts.Node): void => {
			this._typescript.declaration_structure.interface_declaration(declaration).visit(
				(interface_declaration) => {
					shapes.push(...this.collect_type(interface_declaration));
				},
				() => {
					this._typescript.member_declaration.type_alias_declaration(declaration).visit(
						(type_alias_declaration) => {
							shapes.push(...this.collect_type(type_alias_declaration));
						},
						() => undefined,
					);
				},
			);
			this._typescript.traversal.for_each_child(declaration, visit);
		};
		visit(this._source_file);
		return shapes;
	}
}
