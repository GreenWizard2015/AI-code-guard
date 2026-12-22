import type { ObjectDestructuredAliasesContract } from "src/contracts/protocols/lint_runtime_protocols";
import { DestructuredAliasScope } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/destructured_alias_scope";
import type {
	DestructuredAliasCollectorContract,
	DestructuredAliasScopeOptions,
} from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/object-literal-return/types";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract } from "src/shared_services_protocols";
import type { TypeScriptAstExpressionAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstDeclarationAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptObjectAliasDeclarationIndexContract } from "src/typescript_runtime_protocols";
import type ts from "typescript";

/** Responsibilities: _scoped destructuring resolution_, _nested alias collection_. **/
export class ObjectDestructuredAliases implements ObjectDestructuredAliasesContract {
	private readonly _fake_object: FakeObjectContract;
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _declaration_index: TypeScriptObjectAliasDeclarationIndexContract;
	private readonly _expression_adapters: TypeScriptAstExpressionAdapterDependencies;
	private readonly _scope_aliases: WeakMap<ts.Node, DestructuredAliasCollectorContract>;
	private readonly _declaration_adapters: TypeScriptAstDeclarationAdapterDependencies;
	private readonly _typescript_adapters: TypeScriptModuleAdapterDependencies;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _destructured alias scope boundary_. **/
	private scope_boundary(scope: ts.Node): boolean {
		if (this._declaration_adapters.named.is_source_file(scope)) {
			return true;
		}
		return this._typescript_adapters.callable_declaration.function_like(scope).visit(
			() => true,
			() => false,
		);
	}

	/** Responsibilities: _cached destructured alias names_. **/
	private collector_for(scope_origin: ts.Node): DestructuredAliasCollectorContract {
		let scope = scope_origin;
		while (!this.scope_boundary(scope)) {
			scope = scope.parent;
		}
		const cached = this._scope_aliases.get(scope);
		if (cached !== undefined) {
			return cached;
		}
		const options: DestructuredAliasScopeOptions = {
			fake_object: this._fake_object,
			expression_names: this._expression_names,
			declaration_index: this._declaration_index,
			expression_adapters: this._expression_adapters,
			ast_adapters: this._ast_adapters,
			scope,
		};
		const collector = new DestructuredAliasScope(options);
		this._scope_aliases.set(scope, collector);
		return collector;
	}

	/** Responsibilities: _destructured alias initialization_. **/
	public constructor(
		fake_object: FakeObjectContract,
		expression_names: ExpressionNamesContract,
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_adapters: TypeScriptAstExpressionAdapterDependencies,
		ast_adapters: TypeScriptAstAdapterDependencies,
	) {
		this._fake_object = fake_object;
		this._expression_names = expression_names;
		this._declaration_index = declaration_index;
		this._expression_adapters = expression_adapters;
		this._declaration_adapters = ast_adapters.declarations;
		this._typescript_adapters = ast_adapters.typescript;
		this._ast_adapters = ast_adapters;
		this._scope_aliases = new WeakMap<ts.Node, DestructuredAliasCollectorContract>();
	}

	/** Responsibilities: _destructured alias names_. **/
	public names(scope_origin: ts.Node): ReadonlySet<string> {
		return this.collector_for(scope_origin).aliases();
	}

	/** Responsibilities: _destructured alias classification_. **/
	public contains(identifier: ts.Expression, usage_site: ts.Node): boolean {
		if (!this._expression_adapters.shape.is_identifier(identifier)) {
			return false;
		}
		return this.collector_for(usage_site).contains(identifier.text);
	}
}
