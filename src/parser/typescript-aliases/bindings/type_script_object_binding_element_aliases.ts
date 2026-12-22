import type {
	BindingPropertyNameResolverContract,
} from "src/parser/typescript-aliases/protocols";
import ts from "typescript";

/** Responsibilities: _object binding property selection_, _spread expression collection_. **/
export class TypeScriptObjectBindingElementAliases {
	private readonly _binding: ts.BindingElement;
	private readonly _property_names: BindingPropertyNameResolverContract;

	/** Responsibilities: _object binding selection setup_. **/
	public constructor(
		binding: ts.BindingElement,
		property_names: BindingPropertyNameResolverContract,
	) {
		this._binding = binding;
		this._property_names = property_names;
	}

	/** Responsibilities: _object binding property selection_. **/
	public properties(initializer: ts.ObjectLiteralExpression): ts.ObjectLiteralElementLike[] {
		if (this._binding.dotDotDotToken) {
			return [];
		}
		const name = this._property_names.property_name(this._binding);
		if (name.length === 0) {
			return [];
		}
		return initializer.properties.filter((property) => {
			if (property.kind === ts.SyntaxKind.SpreadAssignment) {
				return true;
			}
			if (property.kind === ts.SyntaxKind.PropertyAssignment) {
				return this._property_names.property_name(property.name) === name;
			}
			if (property.kind === ts.SyntaxKind.ShorthandPropertyAssignment) {
				return property.name.text === name;
			}
			return false;
		});
	}

	/** Responsibilities: _matched object property values_. **/
	public property_values(property: ts.ObjectLiteralElementLike): ts.Expression[] {
		const name = this._property_names.property_name(this._binding);
		if (property.kind === ts.SyntaxKind.PropertyAssignment) {
			if (this._property_names.property_name(property.name) === name) {
				return [property.initializer];
			}
			return [];
		}
		if (property.kind === ts.SyntaxKind.ShorthandPropertyAssignment && property.name.text === name) {
			return [property.name];
		}
		return [];
	}

}
