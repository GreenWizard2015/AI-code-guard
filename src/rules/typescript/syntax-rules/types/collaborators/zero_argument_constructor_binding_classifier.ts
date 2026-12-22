import type {
	BindingClassificationQuery,
	ExpectedNameQuery,
	ImportBindingClassificationQuery,
	NamedDeclarationQuery,
	ZeroArgumentConstructorAstAdapters,
} from "src/rules/typescript/syntax-rules/types/collaborators/types";
import type ts from "typescript";

/** Responsibilities: _declaration name matching_, _binding classification_. **/
export class ZeroArgumentConstructorBindingClassifier {
	private readonly _ast: ZeroArgumentConstructorAstAdapters;

	/** Responsibilities: _binding pattern name matching_. **/
	private binding_name_matches(binding_name: ts.BindingName, query: ExpectedNameQuery): boolean {
		if (this._ast.expression_shape.is_identifier(binding_name)) {
			return binding_name.text === query.expected_name;
		}
		return binding_name.elements.some((element) => {
			if (!this._ast.members.is_binding_element(element)) {
				return false;
			}
			const child_query: ExpectedNameQuery = { expected_name: query.expected_name };
			return this.binding_name_matches(element.name, child_query);
		});
	}

	/** Responsibilities: _class declaration name matching_. **/
	private class_declaration_matches(class_query: NamedDeclarationQuery): boolean {
		const { node, expected_name } = class_query;
		if (this._ast.callables.is_class_declaration(node)) {
			return node.name !== undefined && node.name.text === expected_name;
		}
		if (this._ast.callables.is_class_expression(node)) {
			return node.name !== undefined && node.name.text === expected_name;
		}
		if (this._ast.callables.is_function_declaration(node)) {
			return node.name !== undefined && node.name.text === expected_name;
		}
		return false;
	}

	/** Responsibilities: _named declaration name matching_. **/
	private named_declaration_matches(named_query: NamedDeclarationQuery): boolean {
		const { node, expected_name } = named_query;
		if (this._ast.named_declarations.is_enum_declaration(node)) {
			return node.name.text === expected_name;
		}
		if (this._ast.named_declarations.is_module_declaration(node)) {
			return node.name.text === expected_name;
		}
		return false;
	}

	/** Responsibilities: _import binding name matching_. **/
	private import_binding_matches(import_query: NamedDeclarationQuery): boolean {
		const { node, expected_name } = import_query;
		if (this._ast.module_bindings.is_import_clause(node)) {
			return node.name !== undefined && node.name.text === expected_name;
		}
		if (this._ast.module_bindings.is_import_specifier(node)) {
			return node.name.text === expected_name;
		}
		if (this._ast.module_bindings.is_namespace_import(node)) {
			return node.name.text === expected_name;
		}
		return false;
	}

	/** Responsibilities: _binding AST dependencies_. **/
	public constructor(ast_adapters: ZeroArgumentConstructorAstAdapters) {
		this._ast = ast_adapters;
	}

	/** Responsibilities: _declaration name matching_. **/
	public declaration_matches(declaration: ts.Node, query: ExpectedNameQuery): boolean {
		if (this._ast.members.is_variable_declaration(declaration)) {
			return this.binding_name_matches(declaration.name, query);
		}
		if (this._ast.members.is_parameter(declaration)) {
			return this.binding_name_matches(declaration.name, query);
		}
		const declaration_query: NamedDeclarationQuery = { node: declaration, expected_name: query.expected_name };
		if (this.class_declaration_matches(declaration_query)) {
			return true;
		}
		if (this.named_declaration_matches(declaration_query)) {
			return true;
		}
		return this.import_binding_matches(declaration_query);
	}

	/** Responsibilities: _local class binding classification_. **/
	public class_binding(query: BindingClassificationQuery): boolean {
		const binding = query.binding;
		if (this._ast.callables.is_class_declaration(binding)) {
			return true;
		}
		if (this._ast.callables.is_class_expression(binding)) {
			return true;
		}
		if (!this._ast.members.is_variable_declaration(binding)) {
			return false;
		}
		if (binding.initializer === undefined) {
			return false;
		}
		return this._ast.callables.is_class_expression(binding.initializer);
	}

	/** Responsibilities: _import binding classification_. **/
	public import_binding(query: ImportBindingClassificationQuery): boolean {
		const binding = query.binding;
		if (query.is_namespace) {
			return this._ast.module_bindings.is_namespace_import(binding);
		}
		if (this._ast.module_bindings.is_import_clause(binding)) {
			return true;
		}
		return this._ast.module_bindings.is_import_specifier(binding);
	}
}
