import type {
	CallableImportedHelperSourceLookup,
	DestructuredHelperBindingInstance,
	DestructuredHelperBindingQuery,
	DestructuredHelperInstanceIndexRequest,
	ImportedHelperProcessSource,
	PropertyAssignmentLookup,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/imported-helpers/type_script_imported_helper_usage_types";
import type { ProcessAnalysisResultContract } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import { FoundCallbackValue as FoundProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import { FoundCallbackValue as MissingProcessAnalysisResult } from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _destructured helper instances_, _helper object properties_. **/
export class TypeScriptDestructuredHelperInstanceIndex {
	private readonly _instances: Map<string, ImportedHelperProcessSource>;
	private readonly _helper_source_for: CallableImportedHelperSourceLookup;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _destructured binding validation_. **/
	private binding_instance(
		instance_query: DestructuredHelperBindingQuery,
	): ProcessAnalysisResultContract<DestructuredHelperBindingInstance> {
		return this.binding_name(instance_query).flat_map((name) =>
			this.binding_object(instance_query).flat_map((object) =>
				this.binding_property_name(instance_query).map((property_name) => ({ name, property_name, object })),
			),
		);
	}

	/** Responsibilities: _destructured binding name_. **/
	private binding_name(name_query: DestructuredHelperBindingQuery): ProcessAnalysisResultContract<string> {
		const binding_name = name_query.binding.name;
		return this._typescript.syntax.identifier(binding_name).visit(
			(identifier) => new FoundProcessAnalysisResult(identifier.text),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _destructured object initializer_. **/
	private binding_object(
		object_query: DestructuredHelperBindingQuery,
	): ProcessAnalysisResultContract<ts.ObjectLiteralExpression> {
		const initializer = object_query.node.initializer;
		if (initializer === undefined) {
			return new MissingProcessAnalysisResult();
		}
		return this._typescript.expression_shape.object_literal_expression(initializer).visit(
			(object_literal) => new FoundProcessAnalysisResult(object_literal),
			() => new MissingProcessAnalysisResult(),
		);
	}

	/** Responsibilities: _destructured property key_. **/
	private binding_property_name(property_query: DestructuredHelperBindingQuery): ProcessAnalysisResultContract<string> {
		const property_name = property_query.binding.propertyName ?? property_query.binding.name;
		return this._typescript.syntax.identifier(property_name).visit(
			(identifier) => new FoundProcessAnalysisResult(identifier.text),
			() =>
				this._typescript.syntax.string_literal(property_name).visit(
					(string_literal) => new FoundProcessAnalysisResult(string_literal.text),
					() => new MissingProcessAnalysisResult(),
				),
		);
	}

	/** Responsibilities: _destructured imported instance_. **/
	private append_binding_instance(query: DestructuredHelperBindingQuery): void {
		const binding = this.binding_instance(query);
		binding.visit(
			() => undefined,
			(value) => {
				const property = this.property_assignment({ object: value.object, name: value.property_name });
				property.visit(
					() => undefined,
					(match) => this.append_value(value.name, match.initializer, query.node),
				);
			},
		);
	}

	/** Responsibilities: _destructured value registration_. **/
	private append_value(name: string, value: ts.Expression, location: ts.Node): void {
		const new_expression = this._typescript.expression_construction.new_expression(value).visit(
			(expression) => expression,
			() => undefined,
		);
		if (new_expression === undefined) {
			this._typescript.syntax.identifier(value).visit(
				(identifier) => this.append_existing_instance(name, identifier.text),
				() => undefined,
			);
			return;
		}
		this._typescript.syntax.identifier(new_expression.expression).visit(
			(constructor_name) => {
				const imported = this._helper_source_for({ name: constructor_name.text, location, visited: new Set() });
				imported.visit(
					() => undefined,
					(source) => this._instances.set(name, source),
				);
			},
			() => undefined,
		);
	}

	/** Responsibilities: _existing instance alias_. **/
	private append_existing_instance(name: string, existing_name: string): void {
		const imported = this._instances.get(existing_name);
		if (imported !== undefined) {
			this._instances.set(name, imported);
		}
	}

	/** Responsibilities: _property name matching_. **/
	private property_name_matches(property_name: ts.PropertyName, searched_name: string): boolean {
		return this._typescript.syntax.identifier(property_name).visit(
			(identifier) => identifier.text === searched_name,
			() =>
				this._typescript.syntax.string_literal(property_name).visit(
					(string_literal) => string_literal.text === searched_name,
					() => false,
				),
		);
	}

	/** Responsibilities: _matching property assignment_. **/
	private matching_property_assignment(
		candidate: ts.ObjectLiteralElementLike,
		expected_name: string,
	): ProcessAnalysisResultContract<ts.PropertyAssignment> {
		return this._typescript.expression_shape.property_assignment(candidate).visit(
			(property_assignment) => {
				if (!this.property_name_matches(property_assignment.name, expected_name)) {
					return new MissingProcessAnalysisResult<ts.PropertyAssignment>();
				}
				return new FoundProcessAnalysisResult(property_assignment);
			},
			() => new MissingProcessAnalysisResult<ts.PropertyAssignment>(),
		);
	}

	/** Responsibilities: _destructured instance index initialization_. **/
	public constructor(request: DestructuredHelperInstanceIndexRequest, typescript: TypeScriptModuleAdapterDependencies) {
		this._typescript = typescript;
		this._instances = request.instances;
		this._helper_source_for = request.helper_source_for;
	}

	/** Responsibilities: _matching object property lookup_. **/
	public property_assignment(query: PropertyAssignmentLookup): ProcessAnalysisResultContract<ts.PropertyAssignment> {
		for (const candidate of query.object.properties) {
			const match = this.matching_property_assignment(candidate, query.name);
			const found = match.visit(
				() => false,
				() => true,
			);
			if (found) {
				return match;
			}
		}
		return new MissingProcessAnalysisResult();
	}

	/** Responsibilities: _destructured binding index_. **/
	public append(node: ts.VariableDeclaration): void {
		this._typescript.declaration_structure.object_binding_pattern(node.name).visit(
			(binding_pattern) => {
				for (const binding of binding_pattern.elements) {
					this.append_binding_instance({ node, binding });
				}
			},
			() => undefined,
		);
	}
}
