import type {
	CallableTestCallbackObjectValue,
	CallableTestCallbackStringAliasValue,
	CallbackPropertyResolutionRequest,
	TestCallbackPropertyDependencies,
} from "src/rules/typescript/syntax-rules/ast/verifier/file-rules/source-analysis/types";
import {
	FoundCallbackValue,
	FoundCallbackValue as MissingCallbackValue,
} from "src/rules/typescript/syntax-rules/ast/verifier/found_callback_value";
import type {
	CallbackValueStateContract,
	TestCallbackPropertyQuery,
} from "src/rules/typescript/syntax-rules/ast/verifier/type_script_test_callback_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _test callback property lookup_, _computed callback keys_. **/
export class TypeScriptTestCallbackProperties {
	private readonly _object_value: CallableTestCallbackObjectValue;
	private readonly _resolve_key: CallableTestCallbackStringAliasValue;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callback property key_. **/
	private candidate_property_name(candidate: ts.ObjectLiteralElementLike): string {
		return this._typescript.callable_declaration.method_declaration(candidate).visit(
			(method) => this.property_name_text(method.name),
			() =>
				this._typescript.expression_shape.property_assignment(candidate).visit(
					(property) => this.property_name_text(property.name),
					() => "",
				),
		);
	}

	/** Responsibilities: _static callback property name_. **/
	private property_name_text(name: ts.PropertyName): string {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.syntax.string_literal(name).visit(
					(string_literal) => string_literal.text,
					() =>
						this._typescript.syntax.numeric_literal(name).visit(
							(numeric_literal) => numeric_literal.text,
							() => "",
						),
				),
		);
	}

	/** Responsibilities: _computed callback property match_. **/
	private computed_property_matches(candidate_name: string, query: TestCallbackPropertyQuery): boolean {
		return this._typescript.expression_construction.element_access_expression(query.expression).visit(
			(element_access) => {
				const argument = element_access.argumentExpression;
				return argument !== undefined && this._resolve_key(argument, element_access) === candidate_name;
			},
			() => false,
		);
	}

	/** Responsibilities: _callback property alias match_. **/
	private property_matches(candidate: ts.ObjectLiteralElementLike, query: TestCallbackPropertyQuery): boolean {
		const is_method = this._typescript.callable_declaration.method_declaration(candidate).visit(
			() => true,
			() => false,
		);
		const is_property = this._typescript.expression_shape.property_assignment(candidate).visit(
			() => true,
			() => false,
		);
		if (!is_method && !is_property) {
			return false;
		}
		const candidate_name = this.candidate_property_name(candidate);
		if (candidate_name === query.property_name) {
			return true;
		}
		return this.computed_property_matches(candidate_name, query);
	}

	/** Responsibilities: _computed callback property reference_. **/
	private element_access_reference(
		expression: ts.ElementAccessExpression,
	): CallbackValueStateContract<TestCallbackPropertyQuery> {
		return this._typescript.syntax.identifier(expression.expression).visit(
			(owner) => {
				const argument = expression.argumentExpression;
				let property_name = "";
				if (argument !== undefined) {
					property_name = this._typescript.syntax.string_literal(argument).visit(
						(literal) => literal.text,
						() => "",
					);
				}
				return new FoundCallbackValue<TestCallbackPropertyQuery>({
					owner: owner.text,
					property_name,
					expression,
				});
			},
			() => new MissingCallbackValue(),
		);
	}

	/** Responsibilities: _callback property lookup setup_. **/
	public constructor(dependencies: TestCallbackPropertyDependencies, typescript: TypeScriptModuleAdapterDependencies) {
		this._object_value = dependencies.object_value;
		this._resolve_key = dependencies.resolve_key;
		this._typescript = typescript;
	}

	/** Responsibilities: _callback property reference_. **/
	public reference(expression: ts.Expression): CallbackValueStateContract<TestCallbackPropertyQuery> {
		return this._typescript.expression_shape.property_access_expression(expression).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(owner) =>
						new FoundCallbackValue<TestCallbackPropertyQuery>({
							owner: owner.text,
							property_name: property_access.name.text,
							expression: property_access,
						}),
					() => new MissingCallbackValue(),
				),
			() =>
				this._typescript.expression_construction.element_access_expression(expression).visit(
					(element_access) => this.element_access_reference(element_access),
					() => new MissingCallbackValue(),
				),
		);
	}

	/** Responsibilities: _callback property resolution_. **/
	public resolve(request: CallbackPropertyResolutionRequest): CallbackValueStateContract<ts.ObjectLiteralElementLike> {
		return this._object_value(request.query.owner, request.use_site).flat_map((object) => {
			for (const candidate of object.properties) {
				if (this.property_matches(candidate, request.query)) {
					return new FoundCallbackValue<ts.ObjectLiteralElementLike>(candidate);
				}
			}
			return new MissingCallbackValue();
		});
	}
}
