import type { NodeReadonlyStringSetCache } from "src/cache_types";
import { ObjectCallableBinding } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/object_callable_binding";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { ObjectCallableAliasesContract } from "src/shared_services_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _callable object alias resolution_, _alias usage matching_. **/
export class ObjectCallableAliases implements ObjectCallableAliasesContract {
	private readonly _fake_object: FakeObjectContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _scope_aliases: NodeReadonlyStringSetCache;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _callable alias scope boundary_. **/
	private scope_boundary(scope: ts.Node): boolean {
		if (this._declaration_adapters.named.is_source_file(scope)) {
			return true;
		}
		return this._typescript_adapters.callable_declaration.function_like(scope).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _callable alias initialization_. **/
	public constructor(
		fake_object: FakeObjectContract,
		expression_names: ExpressionNamesContract,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._fake_object = fake_object;
		this._expression_names = expression_names;
		this._ast_adapters = ast_adapters;
		this._declaration_adapters = ast_adapters.declarations;
		this._expression_adapters = ast_adapters.expressions;
		this._typescript_adapters = ast_adapters.typescript;
		this._scope_aliases = new WeakMap<ts.Node, ReadonlySet<string>>();
	}

	/** Responsibilities: _callable alias names_. **/
	public names(scope_origin: ts.Node): ReadonlySet<string> {
		let scope = scope_origin;
		while (!this.scope_boundary(scope)) {
			scope = scope.parent;
		}
		const cached = this._scope_aliases.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const binding = new ObjectCallableBinding(this._fake_object, scope, this._expression_names, this._ast_adapters);
		const aliases = binding.collect();
		this._scope_aliases.set(scope, aliases);
		return aliases;
	}

	/** Responsibilities: _callable alias classification_. **/
	public contains(identifier: ts.Expression, usage_site: ts.Node): boolean {
		if (!this._expression_adapters.shape.is_identifier(identifier)) {
			return false;
		}
		return this.names(usage_site).has(identifier.text);
	}
}
