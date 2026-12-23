import type { CallableArraySourceResolver, CallableExpressionVisitor } from "src/analysis_types";
import type { FactoryObjectSourcesContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptFactoryObjectBindingSourcesContract } from "src/contracts/protocols/lint_runtime_protocols";
import type { TypeScriptFactoryObjectPropertySourceQuery } from "src/contracts/protocols/lint_runtime_protocols";
import { TypeScriptFactoryObjectBindingResolution } from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/type_script_factory_object_binding_resolution";
import type {
	DirectPropertySourceRequest,
	ObjectPropertyVisitRequest,
	PropertySourceCandidateRequest,
	SpreadPropertyVisitRequest,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/singletons/factory-analysis/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _object binding source API_, _object property lookup API_. **/
export class TypeScriptFactoryObjectBindingSources implements TypeScriptFactoryObjectBindingSourcesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _object_sources: FactoryObjectSourcesContract;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _spread property value traversal_. **/
	private append_spread_values(request: SpreadPropertyVisitRequest): void {
		const { property, property_name, visitor } = request;
		this._object_sources.append(property.expression, (source) => {
			this.append_property_values(source, property_name, visitor);
		});
	}

	/** Responsibilities: _spread property value traversal_. **/
	private append_property_value(request: ObjectPropertyVisitRequest): boolean {
		const { property, property_name, visitor } = request;
		return this._typescript.expression_shape.spread_assignment(property).visit(
			(spread) => {
				this.append_spread_values({ property: spread, property_name, visitor });
				return false;
			},
			() => {
				if (property.name === undefined) {
					return false;
				}
				if (this._expression_names.static_property_name(property.name) !== property_name) {
					return false;
				}
				return this._typescript.expression_shape.property_assignment(property).visit(
					(assignment) => {
						visitor(assignment.initializer);
						return true;
					},
					() => false,
				);
			},
		);
	}

	/** Responsibilities: _spread source resolution_. **/
	private spread_source(property: ts.SpreadAssignment, query: TypeScriptFactoryObjectPropertySourceQuery): string {
		let source = "";
		this._object_sources.append(property.expression, (initializer) => {
			source = this.property_source({ initializer, property_name: query.property_name });
		});
		return source;
	}

	/** Responsibilities: _direct property value source_. **/
	private property_value_source(property: ts.ObjectLiteralElementLike): string {
		return this._typescript.expression_shape.shorthand_property_assignment(property).visit(
			(shorthand) => shorthand.name.text,
			() =>
				this._typescript.expression_shape.property_assignment(property).visit(
					(assignment) =>
						this._typescript.syntax.identifier(assignment.initializer).visit(
							(identifier) => identifier.text,
							() => "",
						),
					() => "",
				),
		);
	}

	/** Responsibilities: _direct property source resolution_. **/
	private direct_source(request: DirectPropertySourceRequest): string {
		const { property, property_name } = request;
		if (property.name === undefined) {
			return "";
		}
		if (this._expression_names.static_property_name(property.name) !== property_name) {
			return "";
		}
		return this.property_value_source(property);
	}

	/** Responsibilities: _property candidate resolution_. **/
	private candidate_source(request: PropertySourceCandidateRequest): string {
		const { property, query } = request;
		return this._typescript.expression_shape.spread_assignment(property).visit(
			(spread) => this.spread_source(spread, query),
			() => this.direct_source({ property, property_name: query.property_name }),
		);
	}

	/** Responsibilities: _resolver initialization_. **/
	public constructor(
		object_sources: FactoryObjectSourcesContract,
		expression_names: ExpressionNamesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._expression_names = expression_names;
		this._object_sources = object_sources;
		this._typescript = typescript;
	}

	/** Responsibilities: _binding property source_. **/
	public property_source(query: TypeScriptFactoryObjectPropertySourceQuery): string {
		for (let index = query.initializer.properties.length - 1; index >= 0; index -= 1) {
			const property = query.initializer.properties[index];
			if (property === undefined) {
				continue;
			}
			const source = this.candidate_source({ property, query });
			if (source !== "") {
				return source;
			}
		}
		return "";
	}

	/** Responsibilities: _property value traversal_. **/
	public append_property_values(
		initializer: ts.ObjectLiteralExpression,
		property_name: string,
		visitor: CallableExpressionVisitor,
	): void {
		for (let index = initializer.properties.length - 1; index >= 0; index -= 1) {
			const property = initializer.properties[index];
			if (property !== undefined && this.append_property_value({ property, property_name, visitor })) {
				return;
			}
		}
	}

	/** Responsibilities: _object binding resolution_. **/
	public source(
		initializer: ts.ObjectLiteralExpression,
		binding: ts.ObjectBindingPattern,
		name: string,
		array_source: CallableArraySourceResolver,
	): string {
		const resolution = new TypeScriptFactoryObjectBindingResolution({
			initializer,
			binding,
			name,
			array_source,
			object_binding_sources: this,
			expression_names: this._expression_names,
			object_sources: this._object_sources,
			typescript: this._typescript,
		});
		return resolution.resolve();
	}
}
