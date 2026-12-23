import type { Assignment, AssignmentDetails } from "src/model_types";
import { TypeScriptPointlessAssignmentCandidates } from "src/rules/typescript/syntax-rules/ast/verifier/callable-analysis/assignment/type_script_pointless_assignment_candidates";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAssignmentAnalysisContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _assignment chain extraction_, _pointless assignment analysis_. **/
export class TypeScriptAssignmentAnalysis implements TypeScriptAssignmentAnalysisContract {
	private readonly _function_initializer_kinds: ReadonlySet<ts.SyntaxKind>;
	private readonly single_argument = 1;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _first destructured binding name_. **/
	private first_binding_name(name: ts.BindingPattern): string {
		const first = name.elements[0];
		if (!first) {
			return "";
		}
		return this._typescript.declaration_structure.binding_element(first).visit(
			(binding) => this.binding_name(binding.name),
			() => "",
		);
	}

	/** Responsibilities: _constructor argument name extraction_. **/
	private constructor_argument_names(expression: ts.NewExpression): string[] {
		if (!expression.arguments || expression.arguments.length !== this.single_argument) {
			return [];
		}
		for (const argument of expression.arguments) {
			return this._typescript.syntax.identifier(argument).visit(
				(identifier) => [identifier.text],
				() => [],
			);
		}
		return [];
	}

	/** Responsibilities: _object shorthand name extraction_. **/
	private object_shorthand_names(expression: ts.Expression): string[] {
		return this._typescript.expression_shape.object_literal_expression(expression).visit(
			(object) => {
				if (object.properties.length !== this.single_argument) {
					return [];
				}
				for (const property of object.properties) {
					return this._typescript.expression_shape.shorthand_property_assignment(property).visit(
						(shorthand) => [shorthand.name.text],
						() => [],
					);
				}
				return [];
			},
			() => [],
		);
	}

	/** Responsibilities: _creation normalization assignment metadata_. **/
	private create_assignment(
		declaration: ts.VariableDeclaration,
		statement: ts.VariableStatement,
		source_file: ts.SourceFile,
	): Assignment[] {
		const details_list = this.assignment_details(declaration);
		for (const details of details_list) {
			return [
				{
					line: source_file.getLineAndCharacterOfPosition(statement.getStart(source_file)).line,
					...details,
				},
			];
		}
		return [];
	}

	/** Responsibilities: _extraction assignment details variable_. **/
	private assignment_details(declaration: ts.VariableDeclaration): AssignmentDetails[] {
		const name = this.binding_name(declaration.name);
		if (!name) {
			return [];
		}
		if (declaration.initializer === undefined) {
			return [];
		}
		return [
			{
				name,
				initializer: declaration.initializer,
				simple_alias: this._typescript.syntax.identifier(declaration.initializer).visit(
					() => true,
					() => false,
				),
				destructured: this._typescript.syntax.identifier(declaration.name).visit(
					() => false,
					() => true,
				),
			},
		];
	}

	/** Responsibilities: _extraction variable declarations assignment_. **/
	private assignment_declaration(statement: ts.VariableStatement): ts.VariableDeclaration[] {
		if (statement.declarationList.declarations.length !== 1) {
			return [];
		}
		for (const declaration of statement.declarationList.declarations) {
			if (declaration.initializer) {
				return [declaration];
			}
		}
		return [];
	}

	/** Responsibilities: _collection normalization assignments statement_. **/
	/** Responsibilities: _assignment analysis composition_. **/
	public constructor(
		function_initializer_kinds: ReadonlySet<ts.SyntaxKind>,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._function_initializer_kinds = function_initializer_kinds;
		this._typescript = typescript;
	}

	/** Responsibilities: _binding name resolution_. **/
	public binding_name(name: ts.BindingName): string {
		return this._typescript.syntax.identifier(name).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.declaration_structure.array_binding_pattern(name).visit(
					(pattern) => this.first_binding_name(pattern),
					() =>
						this._typescript.declaration_structure.object_binding_pattern(name).visit(
							(pattern) => this.first_binding_name(pattern),
							() => "",
						),
				),
		);
	}

	/** Responsibilities: _return expression name extraction_. **/
	public returned_names_from(statement: ts.Statement): string[] {
		return this._typescript.statement.return_statement(statement).visit(
			(return_statement) => {
				const expression = return_statement.expression;
				if (expression === undefined) {
					return [];
				}
				return this._typescript.expression_construction.new_expression(expression).visit(
					(new_expression) => this.constructor_argument_names(new_expression),
					() =>
						this._typescript.syntax.identifier(expression).visit(
							(identifier) => [identifier.text],
							() => this.object_shorthand_names(expression),
						),
				);
			},
			() => [],
		);
	}

	/** Responsibilities: _assignment value collection_. **/
	public assignment_value(statement: ts.Statement, source_file: ts.SourceFile): Assignment[] {
		return this._typescript.member_declaration.variable_statement(statement).visit(
			(variable_statement) => {
				for (const declaration of this.assignment_declaration(variable_statement)) {
					return this.create_assignment(declaration, variable_statement, source_file);
				}
				return [];
			},
			() => [],
		);
	}

	/** Responsibilities: _reporting assignments introduce pointless_. **/
	public pointless_assignment(candidates: Assignment[], returned_name: string): boolean {
		const candidate_state = new TypeScriptPointlessAssignmentCandidates(
			candidates,
			returned_name,
			this._function_initializer_kinds,
			this._typescript,
		);
		if (candidate_state.pointless_single_assignment()) {
			return true;
		}
		return candidate_state.pointless_assignment_chain();
	}
}
