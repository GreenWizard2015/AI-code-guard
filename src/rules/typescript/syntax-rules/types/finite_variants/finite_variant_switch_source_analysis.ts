import type {
	FiniteVariantMembers,
	FiniteVariantSwitchSourceAnalysisContract,
} from "src/rules/typescript/syntax-rules/types/types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _switch source type resolution_, _variant source lookup_. **/
export class FiniteVariantSwitchSourceAnalysis implements FiniteVariantSwitchSourceAnalysisContract {
	private readonly _members_by_type: ReadonlyMap<string, FiniteVariantMembers>;
	private readonly _discriminants_by_type: ReadonlyMap<string, string>;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _source discriminant matching_. **/
	private matches_source_discriminant(source_type: string, expression: ts.Expression): boolean {
		const discriminant = this._discriminants_by_type.get(source_type);
		if (discriminant === undefined) {
			return this._typescript.syntax.identifier(expression).visit(
				() => true,
				() => false,
			);
		}
		const expression_discriminant = this._typescript.expression_shape.property_access_expression(expression).visit(
			(property_access) => property_access.name.text,
			() => "",
		);
		return expression_discriminant === discriminant;
	}

	/** Responsibilities: _switch source dependency initialization_. **/
	public constructor(
		members_by_type: ReadonlyMap<string, FiniteVariantMembers>,
		discriminants_by_type: ReadonlyMap<string, string>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._members_by_type = members_by_type;
		this._discriminants_by_type = discriminants_by_type;
		this._typescript = typescript;
	}

	/** Responsibilities: _callable source parameter type_. **/
	public source_type(callable_owner: ts.Node, parameter_name: string): string {
		return this._typescript.callable_declaration.function_like(callable_owner).visit(
			(callable) => {
				for (const parameter of callable.parameters) {
					const matches_name = this._typescript.syntax.identifier(parameter.name).visit(
						(name) => name.text === parameter_name,
						() => false,
					);
					if (!matches_name) {
						continue;
					}
					if (parameter.type === undefined) {
						return "";
					}
					return this._typescript.type_syntax.type_reference_node(parameter.type).visit(
						(type_reference) =>
							this._typescript.syntax.identifier(type_reference.typeName).visit(
								(type_name) => type_name.text,
								() => "",
							),
						() => "",
					);
				}
				return "";
			},
			() => "",
		);
	}

	/** Responsibilities: _callable result type resolution_. **/
	public target_type(returning_callable: ts.Node): string {
		return this._typescript.callable_declaration.function_like(returning_callable).visit(
			(callable) => {
				if (callable.type === undefined) {
					return "";
				}
				return this._typescript.type_syntax.type_reference_node(callable.type).visit(
					(type_reference) =>
						this._typescript.syntax.identifier(type_reference.typeName).visit(
							(type_name) => type_name.text,
							() => "",
						),
					() => "",
				);
			},
			() => "",
		);
	}

	/** Responsibilities: _nearest callable ownership_. **/
	public owner(node: ts.Node): ts.Node {
		let current = node.parent;
		while (current !== undefined) {
			const owner = this._typescript.callable_declaration.function_like(current).visit(
				(callable) => callable,
				() => undefined,
			);
			if (owner !== undefined) {
				return owner;
			}
			current = current.parent;
		}
		return node.getSourceFile();
	}

	/** Responsibilities: _switch source binding extraction_. **/
	public source_name(node: ts.Expression): string {
		const direct_name = this._typescript.syntax.identifier(node).visit(
			(identifier) => identifier.text,
			() => "",
		);
		if (direct_name.length > 0) {
			return direct_name;
		}
		return this._typescript.expression_shape.property_access_expression(node).visit(
			(property_access) =>
				this._typescript.syntax.identifier(property_access.expression).visit(
					(receiver) => receiver.text,
					() => "",
				),
			() => "",
		);
	}

	/** Responsibilities: _source variants for switch_. **/
	public source_variants(node: ts.SwitchStatement, owner: ts.Node): FiniteVariantMembers {
		const source_name = this.source_name(node.expression);
		if (source_name.length === 0) {
			return new Set();
		}
		const source_type = this.source_type(owner, source_name);
		const members = this._members_by_type.get(source_type);
		if (members === undefined || !this.matches_source_discriminant(source_type, node.expression)) {
			return new Set();
		}
		return members;
	}
}
