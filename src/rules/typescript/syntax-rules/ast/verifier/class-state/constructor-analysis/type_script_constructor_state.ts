import { TypeScriptConstructorAssignments } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/constructor-analysis/type_script_constructor_assignments";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptClassFieldClassifierContract,
	TypeScriptClassFieldReadIndex,
	TypeScriptConstructorAssignmentsContract,
} from "src/typescript_analysis_protocols";
import type ts from "typescript";

/** Responsibilities: _field usage analysis_, _constructor state retention_. **/
export class TypeScriptConstructorState {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _field_reads: TypeScriptClassFieldReadIndex;
	private readonly _classifier: TypeScriptClassFieldClassifierContract;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _constructor_assignments: Map<ts.ConstructorDeclaration, TypeScriptConstructorAssignmentsContract>;

	/** Responsibilities: _owned collaborator usage_. **/
	private used_collaborator(
		member: ts.ClassElement,
		fields: TypeScriptClassFieldReadIndex,
		classifier: TypeScriptClassFieldClassifierContract,
	): boolean {
		return this._typescript.binding_analysis.named_property(member).visit(
			(property) => {
				const declaration = property.declaration();
				const initializer = declaration.initializer;
				if (initializer === undefined) {
					return false;
				}
				return this._typescript.expression_construction.new_expression(initializer).visit(
					() => {
						const field_name = property.name().text;
						if (!fields.used_fields.has(field_name)) {
							return false;
						}
						const classification = classifier.field(field_name);
						return !classification.data && !classification.collection;
					},
					() => false,
				);
			},
			() => false,
		);
	}

	/** Responsibilities: _owned collaborator detection_. **/
	private owns_used_collaborator(
		fields: TypeScriptClassFieldReadIndex,
		classifier: TypeScriptClassFieldClassifierContract,
	): boolean {
		for (const member of this._declaration.members) {
			if (this.used_collaborator(member, fields, classifier)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _class constructor analysis cache_. **/
	private prepare_assignments(field_reads: TypeScriptClassFieldReadIndex): void {
		if (this._constructor_assignments.size > 0) {
			return;
		}
		for (const member of this._declaration.members) {
			this._typescript.declaration_structure.constructor_declaration(member).visit(
				(constructor_declaration) =>
					this._constructor_assignments.set(
						constructor_declaration,
						new TypeScriptConstructorAssignments(
							constructor_declaration,
							field_reads,
							this._classifier,
							this._ast_adapters,
						),
					),
				() => undefined,
			);
			if (this._constructor_assignments.size > 0) {
				break;
			}
		}
	}

	/** Responsibilities: _constructor state analysis initialization_. **/
	public constructor(
		declaration: ts.ClassLikeDeclaration,
		classifier: TypeScriptClassFieldClassifierContract,
		field_reads: TypeScriptClassFieldReadIndex,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._declaration = declaration;
		this._field_reads = field_reads;
		this._classifier = classifier;
		this._ast_adapters = ast_adapters;
		this._typescript = ast_adapters.typescript;
		this._constructor_assignments = new Map();
	}

	/** Responsibilities: _constructor dependency retention_. **/
	public retains_dependency(): boolean {
		if (this.owns_used_collaborator(this._field_reads, this._classifier)) {
			return true;
		}
		this.prepare_assignments(this._field_reads);
		for (const assignments of this._constructor_assignments.values()) {
			return assignments.retains_dependency();
		}
		return false;
	}

	/** Responsibilities: _constructor value invariant_. **/
	public retains_value_invariant(): boolean {
		this.prepare_assignments(this._field_reads);
		for (const assignments of this._constructor_assignments.values()) {
			return assignments.retains_value_invariant();
		}
		return false;
	}
}
