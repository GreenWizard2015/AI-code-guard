import { JestExecutionRegion } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/jest_execution_region";
import type { JestAsyncAdapters } from "src/rules/typescript/syntax-rules/ast/verifier/jest-rules/async/types";
import type { JestBindingIndexContract } from "src/testing_protocols";
import type { TypeScriptCompilerSemanticsAdapterProtocol } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _mutable state classification_, _mutation detection_. **/
export class JestModuleState {
	private readonly _shared_mutation_methods: ReadonlySet<string>;
	private readonly _bindings: JestBindingIndexContract;
	private readonly _module_declarations: Set<ts.Declaration>;
	private readonly _adapters: JestAsyncAdapters;
	private readonly _compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _declaration_members: TypeScriptAstMemberDeclarationAdapterProtocol;

	/** Responsibilities: _mutable declaration classification_. **/
	private mutable_declaration(statement: ts.VariableStatement, declaration: ts.VariableDeclaration): boolean {
		const initializer = declaration.initializer;
		if (initializer === undefined) {
			return !this._compiler_semantics.constant_variable_list(statement.declarationList);
		}
		if (this._expression_shape.is_array_literal(initializer)) {
			return true;
		}
		if (this._expression_shape.is_object_literal(initializer)) {
			return true;
		}
		return this._expression_shape.is_new_expression(initializer);
	}

	/** Responsibilities: _assignment mutation registration_. **/
	private append_assignment_mutation(mutations: Set<string>, assignment: ts.Node): void {
		if (!this._expression_shape.is_binary_expression(assignment)) {
			return;
		}
		if (!this._compiler_semantics.assignment_operator(assignment.operatorToken)) {
			return;
		}
		if (this._expression_shape.is_identifier(assignment.left)) {
			if (this._bindings.binding_is(assignment.left, this._module_declarations)) {
				mutations.add(assignment.left.text);
			}
		}
	}

	/** Responsibilities: _property mutation receiver_. **/
	private mutation_receiver(expression: ts.Expression): ts.Expression {
		let receiver = expression;
		while (true) {
			if (this._expression_shape.is_property_access(receiver)) {
				receiver = receiver.expression;
				continue;
			}
			if (this._expression_shape.is_element_access(receiver)) {
				receiver = receiver.expression;
				continue;
			}
			return receiver;
		}
	}

	/** Responsibilities: _named module mutation_. **/
	private module_mutation(owner: ts.Identifier, method_name: string): boolean {
		if (!this._bindings.binding_is(owner, this._module_declarations)) {
			return false;
		}
		return this._shared_mutation_methods.has(method_name);
	}

	/** Responsibilities: _mutation target collection_. **/
	private append_call_mutation(mutations: Set<string>, call_candidate: ts.Node): void {
		const shape = this._expression_shape;
		if (!shape.is_call_expression(call_candidate)) {
			return;
		}
		if (!shape.is_property_access(call_candidate.expression)) {
			return;
		}
		const owner = this.mutation_receiver(call_candidate.expression.expression);
		if (!shape.is_identifier(owner)) {
			return;
		}
		if (this.module_mutation(owner, call_candidate.expression.name.text)) {
			mutations.add(owner.text);
		}
	}

	/** Responsibilities: _module state initialization_. **/
	public constructor(
		shared_mutation_methods: ReadonlySet<string>,
		bindings: JestBindingIndexContract,
		adapters: JestAsyncAdapters,
		compiler_semantics: TypeScriptCompilerSemanticsAdapterProtocol,
	) {
		this._shared_mutation_methods = shared_mutation_methods;
		this._bindings = bindings;
		this._module_declarations = new Set<ts.Declaration>();
		this._adapters = adapters;
		this._expression_shape = adapters.expressions.shape;
		this._declaration_members = adapters.declarations.members;
		this._compiler_semantics = compiler_semantics;
	}

	/** Responsibilities: _mutable module declaration collection_. **/
	public declarations(source_file: ts.SourceFile): ReadonlySet<ts.Declaration> {
		for (const statement of source_file.statements) {
			if (!this._declaration_members.is_variable_statement(statement)) {
				continue;
			}
			for (const declaration of statement.declarationList.declarations) {
				if (!this._expression_shape.is_identifier(declaration.name)) {
					continue;
				}
				if (this.mutable_declaration(statement, declaration)) {
					this._module_declarations.add(declaration);
				}
			}
		}
		return this._module_declarations;
	}

	/** Responsibilities: _module state mutations_. **/
	public mutations(module_scope: ts.Node): ReadonlySet<string> {
		const mutations = new Set<string>();
		const region = new JestExecutionRegion(
			module_scope,
			(current) => {
				this.append_assignment_mutation(mutations, current);
				this.append_call_mutation(mutations, current);
			},
			this._adapters,
		);
		region.visit();
		return mutations;
	}
}
