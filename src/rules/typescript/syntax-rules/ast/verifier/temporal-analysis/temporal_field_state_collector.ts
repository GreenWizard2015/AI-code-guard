import type { TemporalCallableState } from "src/contracts/types/type_script_rule_group_types";
import { TemporalCallableFieldAccessCollector } from "src/rules/typescript/syntax-rules/ast/verifier/temporal-analysis/temporal_callable_field_access_collector";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _class field access analysis_, _callable state aggregation_. **/
export class TemporalFieldStateCollector {
	private readonly _source_file: ts.SourceFile;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable member classification_. **/
	private is_callable_member(member: ts.Node): boolean {
		return this._typescript.callable_declaration.method_declaration(member).visit(
			() => true,
			() =>
				this._typescript.declaration_structure.constructor_declaration(member).visit(
					() => true,
					() =>
						this._typescript.callable_declaration.getter_declaration(member).visit(
							() => true,
							() =>
								this._typescript.callable_declaration.setter_declaration(member).visit(
									() => true,
									() => false,
								),
						),
				),
		);
	}

	/** Responsibilities: _field initialization_. **/
	public constructor(source_file: ts.SourceFile, typescript: TypeScriptModuleAdapterDependencies) {
		this._source_file = source_file;
		this._typescript = typescript;
	}

	/** Responsibilities: _class callable state collection_. **/
	public callables(node: ts.ClassDeclaration): TemporalCallableState[] {
		const result: TemporalCallableState[] = [];
		for (const member of node.members) {
			if (this.is_callable_member(member)) {
				const callable_state = new TemporalCallableFieldAccessCollector(member, this._typescript);
				callable_state.collect();
				result.push({
					node: member,
					writes: new Set(callable_state.field_names_written()),
					reads: new Set(callable_state.field_names_read()),
				});
			}
		}
		return result;
	}

	/** Responsibilities: _field initialization state_. **/
	public initialized_fields(node: ts.ClassDeclaration): Set<string> {
		const initialized = new Set<string>();
		for (const member of node.members) {
			this._typescript.member_declaration.property_declaration(member).visit(
				(property) => {
					if (property.initializer !== undefined) {
						initialized.add(property.name.getText(this._source_file));
					}
				},
				() => undefined,
			);
		}
		return initialized;
	}
}
