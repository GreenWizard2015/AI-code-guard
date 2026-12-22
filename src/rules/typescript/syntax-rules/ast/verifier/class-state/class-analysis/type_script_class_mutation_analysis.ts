import { TypeScriptMutableCollectionOwnership } from "src/rules/typescript/syntax-rules/ast/verifier/class-state/class-analysis/type_script_mutable_collection_ownership";
import type {
	TypeScriptAstAdapterDependencies,
	TypeScriptAstCompilerDependencies,
	TypeScriptAstDeclarationAdapterDependencies,
	TypeScriptAstExpressionAdapterDependencies,
	TypeScriptModuleAdapterDependencies,
} from "src/type_script_ast_compiler_operation_adapter_protocols";
import ts from "typescript";

/** Responsibilities: _readonly field index_, _class collection mutation analysis_. **/
export class TypeScriptClassMutationAnalysis {
	private readonly _declaration: ts.ClassLikeDeclaration;
	private readonly _collection_mutators: ReadonlySet<string>;
	private readonly _fields: Set<string>;
	private readonly _mutated: Set<string>;
	private readonly _declarations: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expressions: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;
	private readonly _compiler: TypeScriptAstCompilerDependencies;
	private readonly _methods: Map<string, ts.MethodDeclaration>;
	private readonly _ownership: TypeScriptMutableCollectionOwnership;

	/** Responsibilities: _readonly field eligibility_. **/
	private append_readonly_field(member: ts.Node): void {
		if (!this._declarations.members.is_property_declaration(member)) {
			return;
		}
		const member_name = member.name;
		if (!this._expressions.shape.is_identifier(member_name)) {
			return;
		}
		this._typescript.traversal.modifier_target(member).visit(
			(modifier_target) => {
				const modifiers = this._typescript.traversal.modifiers(modifier_target);
				if (modifiers === undefined) {
					return;
				}
				if (modifiers.some((modifier) => modifier.kind === ts.SyntaxKind.ReadonlyKeyword)) {
					this._fields.add(member_name.text);
				}
			},
			() => undefined,
		);
	}

	/** Responsibilities: _readonly field identification_. **/
	private index_readonly_fields(): void {
		for (const member of this._declaration.members) {
			this.append_readonly_field(member);
		}
	}

	/** Responsibilities: _class method lookup_. **/
	private index_methods(): void {
		for (const member of this._declaration.members) {
			if (!this._declarations.callables.is_method_declaration(member)) {
				continue;
			}
			const name = member.name;
			if (name === undefined || !this._expressions.shape.is_identifier(name)) {
				continue;
			}
			this._methods.set(name.text, member);
		}
	}

	/** Responsibilities: _owned mutable argument propagation_. **/
	private append_mutated_argument(
		argument: ts.Expression,
		parameter: ts.ParameterDeclaration,
		mutating_parameters: ReadonlySet<string>,
	): void {
		if (!this._expressions.shape.is_identifier(parameter.name)) {
			return;
		}
		if (!this._expressions.shape.is_property_access(argument)) {
			return;
		}
		if (argument.expression.kind !== ts.SyntaxKind.ThisKeyword) {
			return;
		}
		const field_name = argument.name.text;
		if (this._fields.has(field_name) && mutating_parameters.has(parameter.name.text)) {
			this._mutated.add(field_name);
		}
	}

	/** Responsibilities: _mutator parameter lookup_. **/
	private mutating_parameters(method: ts.MethodDeclaration): ReadonlySet<string> {
		const parameters = new Set<string>();
		const visit = (node: ts.Node): void => {
			this._typescript.expression_construction.call_expression(node).visit(
				(call) => {
					if (!this._expressions.shape.is_property_access(call.expression)) {
						return;
					}
					const receiver = call.expression.expression;
					if (this._expressions.shape.is_identifier(receiver)) {
						if (this._collection_mutators.has(call.expression.name.text)) {
							parameters.add(receiver.text);
						}
					}
				},
				() => undefined,
			);
			this._compiler.traversal.for_each_child(node, visit);
		};
		if (method.body !== undefined) {
			visit(method.body);
		}
		return parameters;
	}

	/** Responsibilities: _method argument mutation propagation_. **/
	private append_argument_mutations(call: ts.CallExpression, method: ts.MethodDeclaration): void {
		const mutating_parameters = this.mutating_parameters(method);
		for (let index = 0; index < call.arguments.length; index += 1) {
			const argument = call.arguments[index];
			const parameter = method.parameters[index];
			if (argument === undefined || parameter === undefined) {
				continue;
			}
			this.append_mutated_argument(argument, parameter, mutating_parameters);
		}
	}

	/** Responsibilities: _internal collection mutation propagation_. **/
	private append_mutated_arguments(call: ts.CallExpression): void {
		if (!this._expressions.shape.is_property_access(call.expression)) {
			return;
		}
		if (call.expression.expression.kind !== ts.SyntaxKind.ThisKeyword) {
			return;
		}
		const method = this._methods.get(call.expression.name.text);
		if (method === undefined) {
			return;
		}
		this.append_argument_mutations(call, method);
	}

	/** Responsibilities: _direct collection mutation analysis_. **/
	private append_direct_mutation(expression: ts.Expression): void {
		if (!this._expressions.shape.is_property_access(expression)) {
			return;
		}
		const field_name = this._ownership.owned_field(expression.expression);
		if (this._fields.has(field_name) && this._collection_mutators.has(expression.name.text)) {
			this._mutated.add(field_name);
		}
	}

	/** Responsibilities: _class mutation analysis initialization_. **/
	public constructor(
		declaration: ts.ClassLikeDeclaration,
		collection_mutators: ReadonlySet<string>,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._declaration = declaration;
		this._collection_mutators = collection_mutators;
		this._declarations = ast_adapters.declarations;
		this._expressions = ast_adapters.expressions;
		this._typescript = ast_adapters.typescript;
		this._compiler = ast_adapters.compiler;
		this._fields = new Set<string>();
		this._mutated = new Set<string>();
		this._methods = new Map<string, ts.MethodDeclaration>();
		this._ownership = new TypeScriptMutableCollectionOwnership(
			declaration,
			this._fields,
			this._declarations,
			this._expressions,
			this._typescript,
		);
	}

	/** Responsibilities: _immutable field index_. **/
	public immutable_fields(): ReadonlySet<string> {
		this.index_readonly_fields();
		return this._fields;
	}

	/** Responsibilities: _readonly field mutation analysis_. **/
	public mutated_fields(): ReadonlySet<string> {
		this.index_readonly_fields();
		this.index_methods();
		const visit = (node: ts.Node): void => {
			this._typescript.expression_construction.call_expression(node).visit(
				(call) => {
					this.append_mutated_arguments(call);
					this.append_direct_mutation(call.expression);
				},
				() => undefined,
			);
			this._typescript.expression_construction.new_expression(node).visit(
				(new_expression) => {
					for (const field_name of this._ownership.mutable_arguments(new_expression)) {
						this._mutated.add(field_name);
					}
				},
				() => undefined,
			);
			this._compiler.traversal.for_each_child(node, visit);
		};
		visit(this._declaration);
		return this._mutated;
	}
}
