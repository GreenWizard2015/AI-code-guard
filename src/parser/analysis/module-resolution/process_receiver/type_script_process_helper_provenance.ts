import { TypeScriptProcessArgumentCallGraph } from "src/parser/analysis/module-resolution/process_receiver/type_script_create_require_process_call_graph";
import type { ProcessHelperProvenanceContract } from "src/parser/analysis/module-resolution/protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type {
	TypeScriptAstExpressionLiteralAdapterProtocol,
	TypeScriptAstExpressionShapeAdapterProtocol,
} from "src/type_script_ast_expression_adapter_protocols";
import type {
	CallableProcessArgumentClassifier,
	ParameterNameQuery,
	ParameterPathQuery,
	ProcessParameterQuery,
	ProcessParameterScopeQuery,
} from "src/type_script_create_require_import_collector_types";
import type ts from "typescript";

/** Responsibilities: _helper parameter binding_, _process provenance tracking_. **/
class TypeScriptProcessHelperProvenance implements ProcessHelperProvenanceContract {
	private readonly _source_file: ts.SourceFile;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _literals: TypeScriptAstExpressionLiteralAdapterProtocol;

	/** Responsibilities: _function declaration binding name_. **/
	private function_declaration_binding(candidate: ts.FunctionDeclaration): string {
		if (candidate.name === undefined) {
			return "";
		}
		return candidate.name.text;
	}

	/** Responsibilities: _object method binding name_. **/
	private object_method_binding(candidate: ts.MethodDeclaration): string {
		const method = candidate;
		if (!this._shape.is_identifier(method.name)) {
			return "";
		}
		const object = method.parent;
		if (!this._shape.is_object_literal(object)) {
			return "";
		}
		const variable = object.parent;
		if (!this._members.is_variable_declaration(variable) || !this._shape.is_identifier(variable.name)) {
			return "";
		}
		return `${variable.name.text}.${method.name.text}`;
	}

	/** Responsibilities: _variable initializer binding name_. **/
	private variable_initializer_binding(candidate: ts.SignatureDeclaration): string {
		const parent = candidate.parent;
		if (!this._members.is_variable_declaration(parent) || !this._shape.is_identifier(parent.name)) {
			return "";
		}
		if (parent.initializer !== candidate) {
			return "";
		}
		return parent.name.text;
	}

	/** Responsibilities: _helper callable name lookup_. **/
	private helper_binding_name(scope: ts.SignatureDeclaration): string {
		if (this._callables.is_function_declaration(scope)) {
			return this.function_declaration_binding(scope);
		}
		if (this._callables.is_method_declaration(scope)) {
			return this.object_method_binding(scope);
		}
		return this.variable_initializer_binding(scope);
	}

	/** Responsibilities: _enclosing callable lookup_. **/
	private enclosing_function(call: ts.CallExpression): ts.Node {
		let scope: ts.Node = call.parent;
		while (!this._callables.is_function_like(scope) && scope.parent !== undefined) {
			scope = scope.parent;
		}
		return scope;
	}

	/** Responsibilities: _parameter process provenance_. **/
	private helper_receives_process(
		parameter_name: string,
		parameter_index: number,
		parameter: ts.ParameterDeclaration,
		helper_name: string,
		classifier: CallableProcessArgumentClassifier,
	): boolean {
		const call_graph = new TypeScriptProcessArgumentCallGraph(this._source_file, this._ast_adapters);
		return call_graph.receives_process({
			helper_request: {
				name: helper_name,
				parameter_index,
				parameter: parameter.name,
				parameter_name,
			},
			classifier,
		});
	}

	/** Responsibilities: _parameter process provenance_. **/
	private parameter_processes_node(
		query: ProcessParameterScopeQuery,
		classifier: CallableProcessArgumentClassifier,
	): boolean {
		const parameter_index = this.parameter_index(query);
		const parameter = query.scope.parameters[parameter_index];
		if (parameter === undefined) {
			return false;
		}
		const helper_name = this.helper_binding_name(query.scope);
		if (helper_name.length === 0) {
			return false;
		}
		return this.helper_receives_process(query.name, parameter_index, parameter, helper_name, classifier);
	}

	/** Responsibilities: _helper parameter lookup_. **/
	private parameter_index(query: ProcessParameterScopeQuery): number {
		return query.scope.parameters.findIndex((parameter) =>
			this.parameter_name_matches({
				binding_name: parameter.name,
				expected_name: query.name,
			}),
		);
	}

	/** Responsibilities: _parameter binding name matching_. **/
	private parameter_name_matches(query: ParameterNameQuery): boolean {
		if (this._shape.is_identifier(query.binding_name)) {
			return query.binding_name.text === query.expected_name;
		}
		for (const element of query.binding_name.elements) {
			if (!this._members.is_binding_element(element)) {
				continue;
			}
			const matches = this.parameter_name_matches({
				binding_name: element.name,
				expected_name: query.expected_name,
			});
			if (matches) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _binding element property path_. **/
	private binding_element_path(element: ts.BindingElement, object_pattern: boolean): string[] {
		const property = element.propertyName;
		if (property !== undefined) {
			if (this._shape.is_identifier(property) || this._literals.is_string_literal(property)) {
				return [property.text];
			}
			return [];
		}
		if (object_pattern && this._shape.is_identifier(element.name)) {
			return [element.name.text];
		}
		return [];
	}

	/** Responsibilities: _nested parameter path accumulation_. **/
	private append_element_path(query: ParameterPathQuery, element: ts.BindingElement, object_pattern: boolean): boolean {
		const branch_path = this.binding_element_path(element, object_pattern);
		const appended = this.append_parameter_path({
			binding_name: element.name,
			expected_name: query.expected_name,
			path: branch_path,
		});
		if (!appended) {
			return false;
		}
		query.path.push(...branch_path);
		return true;
	}

	/** Responsibilities: _helper resolver initialization_. **/
	public constructor(source_file: ts.SourceFile, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._source_file = source_file;
		this._ast_adapters = ast_adapters;
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._shape = ast_adapters.expressions.shape;
		this._literals = ast_adapters.expressions.literals;
	}

	/** Responsibilities: _Node process parameters_. **/
	public node_process_parameter(
		query: ProcessParameterQuery,
		classify_argument: CallableProcessArgumentClassifier,
	): boolean {
		const scope = this.enclosing_function(query.call);
		if (!this._callables.is_function_like(scope)) {
			return false;
		}
		return this.parameter_processes_node({ scope, name: query.name }, classify_argument);
	}

	/** Responsibilities: _destructured parameter path lookup_. **/
	public append_parameter_path(query: ParameterPathQuery): boolean {
		if (this._shape.is_identifier(query.binding_name)) {
			return query.binding_name.text === query.expected_name;
		}
		const object_pattern = this._members.is_object_pattern(query.binding_name);
		for (const element of query.binding_name.elements) {
			if (!this._members.is_binding_element(element)) {
				continue;
			}
			if (this.append_element_path(query, element, object_pattern)) {
				return true;
			}
		}
		return false;
	}
}

export { TypeScriptProcessHelperProvenance as TypeScriptCreateRequireProcessHelperResolver };
