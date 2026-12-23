import {
	MOCK_FACTORY_FRAMEWORK_NAMES,
	MOCK_FACTORY_METHOD_NAME,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/constants";
import { RuntimePatchAliasClosure } from "src/rules/typescript/syntax-rules/runtime/runtime-patching/runtime_patch_alias_closure";
import type {
	CallableNameSet,
	RuntimePatchAliasClosureContract,
	RuntimePatchCallableAliasesContract,
	RuntimePatchExpressionContext,
	RuntimePatchFrameworkAliasIndex,
	RuntimePatchingAstAdapterDependencies,
} from "src/rules/typescript/syntax-rules/runtime/runtime-patching/types";
import type { TypeScriptAstCallableDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstMemberDeclarationAdapterProtocol } from "src/type_script_ast_declaration_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable declaration collection_, _callable alias resolution_. **/
export class RuntimePatchCallableAliases implements RuntimePatchCallableAliasesContract {
	private readonly _source: ts.SourceFile;
	private readonly _framework_aliases: RuntimePatchFrameworkAliasIndex;
	private readonly _declarations: ts.VariableDeclaration[];
	private readonly _callable_names: CallableNameSet;
	private readonly _alias_closure: RuntimePatchAliasClosureContract;
	private readonly _callables: TypeScriptAstCallableDeclarationAdapterProtocol;
	private readonly _members: TypeScriptAstMemberDeclarationAdapterProtocol;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;

	/** Responsibilities: _callable declaration registration_. **/
	private add_callable_declaration(declaration_node: ts.Node): void {
		if (this._callables.is_function_declaration(declaration_node)) {
			this.add_named_function(declaration_node);
			return;
		}
		if (!this._members.is_variable_declaration(declaration_node)) {
			return;
		}
		this.add_callable_variable(declaration_node);
	}

	/** Responsibilities: _named function alias registration_. **/
	private add_named_function(declaration: ts.FunctionDeclaration): void {
		if (declaration.name === undefined) {
			return;
		}
		this._callable_names.add(declaration.name.text);
	}

	/** Responsibilities: _variable callable alias registration_. **/
	private add_callable_variable(variable_declaration: ts.VariableDeclaration): void {
		if (variable_declaration.initializer === undefined) {
			return;
		}
		if (!this._shape.is_identifier(variable_declaration.name)) {
			return;
		}
		this._declarations.push(variable_declaration);
		const context = { expression: variable_declaration.initializer, scope: variable_declaration };
		if (this.callable_initializer(context)) {
			this._callable_names.add(variable_declaration.name.text);
		}
	}

	/** Responsibilities: _callable initializer classification_. **/
	private callable_initializer(context: RuntimePatchExpressionContext): boolean {
		if (this._callables.is_arrow_function(context.expression)) {
			return true;
		}
		if (this._callables.is_function_expression(context.expression)) {
			return true;
		}
		return this.mock_factory(context);
	}

	/** Responsibilities: _mock factory classification_. **/
	private mock_factory(context: RuntimePatchExpressionContext): boolean {
		if (!this._shape.is_call_expression(context.expression)) {
			return false;
		}
		return this.matches_mock_framework(context.expression, context.scope);
	}

	/** Responsibilities: _callable alias propagation_. **/
	private propagate_aliases(): void {
		if (this._callable_names.size > 0) {
			this._alias_closure.append_reachable_aliases(this._callable_names, this._alias_closure.aliases_by_target());
		}
	}

	/** Responsibilities: _mock framework alias check_. **/
	private matches_mock_framework(initializer: ts.CallExpression, scope: ts.Node): boolean {
		if (!this._shape.is_property_access(initializer.expression)) {
			return false;
		}
		if (initializer.expression.name.text !== MOCK_FACTORY_METHOD_NAME) {
			return false;
		}
		for (const framework of MOCK_FACTORY_FRAMEWORK_NAMES) {
			const aliases = this._framework_aliases.get(framework);
			if (aliases === undefined) {
				continue;
			}
			if (aliases.expression_matches(initializer.expression.expression, scope)) {
				return true;
			}
		}
		return false;
	}

	/** Responsibilities: _callable alias index initialization_. **/
	public constructor(
		source: ts.SourceFile,
		framework_aliases: RuntimePatchFrameworkAliasIndex,
		ast_adapters: RuntimePatchingAstAdapterDependencies,
	) {
		this._source = source;
		this._framework_aliases = framework_aliases;
		this._declarations = [];
		this._callable_names = new Set<string>();
		this._callables = ast_adapters.declarations.callables;
		this._members = ast_adapters.declarations.members;
		this._shape = ast_adapters.expressions.shape;
		this._alias_closure = new RuntimePatchAliasClosure(this._declarations, this._shape);
	}

	/** Responsibilities: _callable alias inventory_. **/
	public collect(): void {
		const visit = (node: ts.Node): void => {
			this.add_callable_declaration(node);
			node.forEachChild(visit);
		};
		visit(this._source);
		this.propagate_aliases();
	}

	/** Responsibilities: _callable replacement resolution_. **/
	public callable_replacement(value: ts.Expression): boolean {
		if (this._callables.is_arrow_function(value)) {
			return true;
		}
		if (this._callables.is_function_expression(value)) {
			return true;
		}
		if (this._shape.is_identifier(value)) {
			return this._callable_names.has(value.text);
		}
		return this.mock_factory({ expression: value, scope: value });
	}
}
