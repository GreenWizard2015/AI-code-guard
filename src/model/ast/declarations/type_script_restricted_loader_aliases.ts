import { NODE_MODULE_CONTRACT } from "src/constants";
import { GET_BUILTIN_MODULE_NAME } from "src/constants";
import { RestrictedLoaderBindings } from "src/model/ast/declarations/restricted_loader_bindings";
import type {
	RestrictedLoaderAliasRequest,
	RestrictedLoaderBindingRequest,
	RestrictedLoaderBindingsContract,
	RestrictedLoaderCallRequest,
	RestrictedLoaderDeclarationRequest,
} from "src/model/ast/declarations/type_script_restricted_loader_aliases_types";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _restricted loader alias recognition_, _loader call classification_. **/
export class TypeScriptRestrictedLoaderAliases {
	private readonly _bindings: RestrictedLoaderBindingsContract;
	private readonly _expression_shapes: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _expression_literals: TypeScriptAstExpressionLiteralAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _loader_api_names: ReadonlySet<string>;

	/** Responsibilities: _loader API binding name_. **/
	private binding_api_name(binding: ts.BindingElement): string {
		const property_name = binding.propertyName;
		if (property_name === undefined) {
			return binding.name.getText();
		}
		if (this._expression_shapes.is_identifier(property_name)) {
			return property_name.text;
		}
		if (this._expression_literals.is_string_literal(property_name)) {
			return property_name.text;
		}
		return "";
	}

	/** Responsibilities: _loader property initializer match_. **/
	private property_loader_initializer(initializer: ts.Expression): boolean {
		if (this._expression_shapes.is_property_access(initializer)) {
			return this._loader_api_names.has(initializer.name.text);
		}
		if (!this._expression_shapes.is_element_access(initializer)) {
			return false;
		}
		if (initializer.argumentExpression === undefined) {
			return false;
		}
		if (!this._expression_literals.is_string_literal(initializer.argumentExpression)) {
			return false;
		}
		return this._loader_api_names.has(initializer.argumentExpression.text);
	}

	/** Responsibilities: _destructured loader API match_. **/
	private destructured_loader_alias(query: RestrictedLoaderDeclarationRequest): boolean {
		const declaration_name = query.declaration.name;
		if (!this._declaration_members.is_object_pattern(declaration_name)) {
			return false;
		}
		for (const binding of declaration_name.elements) {
			const matches_alias =
				this._expression_shapes.is_identifier(binding.name) && binding.name.text === query.request.alias_name;
			if (matches_alias && this._loader_api_names.has(this.binding_api_name(binding))) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _variable loader alias resolution_. **/
	private variable_loader_alias(request: RestrictedLoaderAliasRequest): boolean {
		const binding_request: RestrictedLoaderBindingRequest = {
			alias_name: request.alias_name,
			location: request.location,
		};
		const binding = this._bindings.variable_binding(binding_request);
		if (!binding.found) {
			return false;
		}
		if (!this._declaration_members.is_variable_declaration(binding.node)) {
			return false;
		}
		const declaration_query = { request, declaration: binding.node };
		if (this.destructured_loader_alias(declaration_query)) {
			return true;
		}
		return this.initializer_loader_alias(declaration_query);
	}

	/** Responsibilities: _initializer loader alias resolution_. **/
	private initializer_loader_alias(query: RestrictedLoaderDeclarationRequest): boolean {
		const initializer = query.declaration.initializer;
		if (initializer === undefined) {
			return false;
		}
		if (this.property_loader_initializer(initializer)) {
			return true;
		}
		if (!this._expression_shapes.is_identifier(initializer)) {
			return false;
		}
		const visited = new Set([...query.request.visited, query.request.alias_name]);
		return this.recognizes_loader_alias({
			alias_name: initializer.text,
			location: query.declaration,
			visited,
		});
	}

	/** Responsibilities: _element loader call classification_. **/
	private element_loader_call(element_expression: ts.Expression): boolean {
		if (!this._expression_shapes.is_element_access(element_expression)) {
			return false;
		}
		if (element_expression.argumentExpression === undefined) {
			return false;
		}
		if (!this._expression_literals.is_string_literal(element_expression.argumentExpression)) {
			return false;
		}
		return this._loader_api_names.has(element_expression.argumentExpression.text);
	}

	/** Responsibilities: _loader property call classification_. **/
	private property_call(request: RestrictedLoaderCallRequest): boolean {
		if (!this._expression_shapes.is_property_access(request.expression)) {
			return false;
		}
		if (this._loader_api_names.has(request.expression.name.text)) {
			return true;
		}
		if (request.expression.name.text === "call") {
			return this.call(request.expression.expression, request.location);
		}
		if (request.expression.name.text === "apply") {
			return this.call(request.expression.expression, request.location);
		}
		return false;
	}

	/** Responsibilities: _loader alias initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._bindings = new RestrictedLoaderBindings(source_file, ast_adapters);
		this._expression_shapes = ast_adapters.expressions.shape;
		this._expression_literals = ast_adapters.expressions.literals;
		this._declaration_members = ast_adapters.declarations.members;
		this._loader_api_names = new Set([GET_BUILTIN_MODULE_NAME, NODE_MODULE_CONTRACT.create_require]);
	}

	/** Responsibilities: _restricted loader binding recognition_. **/
	public recognizes_loader_alias(request: RestrictedLoaderAliasRequest): boolean {
		if (request.visited.has(request.alias_name)) {
			return false;
		}
		if (this._bindings.imported_create_require(request.alias_name)) {
			return true;
		}
		return this.variable_loader_alias(request);
	}

	/** Responsibilities: _restricted loader call classification_. **/
	public call(query_expression: ts.Expression, location: ts.Node): boolean {
		const request: RestrictedLoaderCallRequest = { expression: query_expression, location };
		if (this._expression_shapes.is_property_access(request.expression)) {
			return this.property_call(request);
		}
		if (this.element_loader_call(request.expression)) {
			return true;
		}
		if (!this._expression_shapes.is_identifier(request.expression)) {
			return false;
		}
		return this.recognizes_loader_alias({
			alias_name: request.expression.text,
			location: request.location,
			visited: new Set(),
		});
	}
}
