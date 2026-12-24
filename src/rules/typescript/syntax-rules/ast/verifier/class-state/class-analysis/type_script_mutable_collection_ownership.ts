import type {
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _mutable collection field ownership_, _owned class field paths_. **/
export class TypeScriptMutableCollectionOwnership {
	private readonly _class_declaration: ts.ClassLikeDeclaration;
	private readonly _readonly_fields: ReadonlySet<string>;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _mutable collection type recognition_. **/
	private mutable_collection_type(type_node: ts.TypeNode): boolean {
		return this._typescript.type_syntax.type_reference_node(type_node).visit(
			(type_reference) => {
				if (!this._expressions.shape.is_identifier(type_reference.typeName)) {
					return false;
				}
				return type_reference.typeName.text === "Map" || type_reference.typeName.text === "Set";
			},
			() => false,
		);
	}

	/** Responsibilities: _mutable collection field classification_. **/
	private mutable_collection_field(member: ts.Node): boolean {
		if (!this._declarations.members.is_property_declaration(member)) {
			return false;
		}
		if (!this._expressions.shape.is_identifier(member.name) || !this._readonly_fields.has(member.name.text)) {
			return false;
		}
		if (member.type === undefined) {
			return false;
		}
		return this.mutable_collection_type(member.type);
	}

	/** Responsibilities: _mutable collection field index_. **/
	private mutable_collection_fields(): ReadonlySet<string> {
		const mutable_fields = new Set<string>();
		for (const member of this._class_declaration.members) {
			if (!this.mutable_collection_field(member)) {
				continue;
			}
			if (!this._declarations.members.is_property_declaration(member)) {
				continue;
			}
			if (!this._expressions.shape.is_identifier(member.name)) {
				continue;
			}
			mutable_fields.add(member.name.text);
		}
		return mutable_fields;
	}

	/** Responsibilities: _mutable collection ownership setup_. **/
	public constructor(
		class_declaration: ts.ClassLikeDeclaration,
		readonly_fields: ReadonlySet<string>,
		declarations: TypeScriptAstDeclarationAdapterDependencies,
		expressions: TypeScriptAstExpressionAdapterDependencies,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._class_declaration = class_declaration;
		this._readonly_fields = readonly_fields;
		this._declarations = declarations;
		this._expressions = expressions;
		this._typescript = typescript;
	}

	/** Responsibilities: _owned field access identification_. **/
	public owned_field(expression: ts.Expression): string {
		const path: string[] = [];
		let current = expression;
		while (this._expressions.shape.is_property_access(current)) {
			path.push(current.name.text);
			current = current.expression;
		}
		if (current.kind !== ts.SyntaxKind.ThisKeyword || path.length === 0) {
			return "";
		}
		const field_name = path.at(-1);
		if (field_name === undefined) {
			return "";
		}
		return field_name;
	}

	/** Responsibilities: _constructor mutable collection arguments_. **/
	public mutable_arguments(construction: ts.NewExpression): ReadonlySet<string> {
		const mutable_arguments = new Set<string>();
		if (construction.arguments === undefined) {
			return mutable_arguments;
		}
		const mutable_fields = this.mutable_collection_fields();
		for (const argument of construction.arguments) {
			const field_name = this.owned_field(argument);
			if (mutable_fields.has(field_name)) {
				mutable_arguments.add(field_name);
			}
		}
		return mutable_arguments;
	}
}
