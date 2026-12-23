import { TypeScriptVariableBinding } from "src/linting/type_script_variable_binding";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type {
	TypeScriptAstCallableDeclarationAdapterProtocol,
	TypeScriptAstMemberDeclarationAdapterProtocol,
	TypeScriptAstNamedDeclarationAdapterProtocol,
} from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { TypeScriptVariableDeclarationIndexContract } from "src/typescript_analysis_protocols";
import type { TypeScriptGlobalCollectionReferenceContract } from "src/typescript_analysis_types";
import type { TypeScriptVariableBindingContract } from "src/typescript_analysis_types";
import type ts from "typescript";

/** Responsibilities: _collection reference context_, _lexical shadow lookup_. **/
export class TypeScriptGlobalCollectionReference implements TypeScriptGlobalCollectionReferenceContract {
	private readonly _identifier: ts.Identifier;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _named_declarations: TypeScriptAstNamedDeclarationAdapterProtocol;
	private readonly _callable_declarations: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _member_declarations: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _expression_shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _parameter name comparison_. **/
	private parameters_shadow_name(parameters: readonly ts.ParameterDeclaration[]): boolean {
		for (const parameter of parameters) {
			if (this._expression_shape.is_identifier(parameter.name) && parameter.name.text === this.name()) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _collection reference initialization_. **/
	public constructor(identifier: ts.Identifier, ast_adapters: TypeScriptAstAdapterDependencies) {
		this._identifier = identifier;
		this._ast_adapters = ast_adapters;
		this._named_declarations = ast_adapters.declarations.named;
		this._callable_declarations = ast_adapters.declarations.callables;
		this._member_declarations = ast_adapters.declarations.members;
		this._expression_shape = ast_adapters.expressions.shape;
	}

	/** Responsibilities: _collection reference name_. **/
	public name(): string {
		return this._identifier.text;
	}

	/** Responsibilities: _function parameter shadowing_. **/
	public parameter_shadowed(): boolean {
		let current: ts.Node = this._identifier;
		while (!this._named_declarations.is_source_file(current)) {
			const parent = current.parent;
			if (parent === undefined) {
				return false;
			}
			if (this._callable_declarations.is_function_like(parent)) {
				const shadows = this.parameters_shadow_name(parent.parameters);
				if (shadows) {
					return true;
				}
			}
			current = parent;
		}
		return false;
	}

	/** Responsibilities: _source-file variable binding cache_. **/
	public variable_bindings(
		cache: WeakMap<ts.SourceFile, TypeScriptVariableBindingContract>,
		declaration_index: TypeScriptVariableDeclarationIndexContract,
	): TypeScriptVariableBindingContract {
		const source_file = this._identifier.getSourceFile();
		let bindings = cache.get(source_file);
		if (bindings === undefined) {
			bindings = new TypeScriptVariableBinding(
				source_file,
				declaration_index,
				this._ast_adapters,
				this._member_declarations,
			);
			cache.set(source_file, bindings);
		}
		return bindings;
	}

	/** Responsibilities: _variable binding identity_. **/
	public matches_declaration(bindings: TypeScriptVariableBindingContract, expected: ts.VariableDeclaration): boolean {
		return bindings.declaration(this.name(), this._identifier) === expected;
	}
}
