import type { RuleContextContract } from "src/linting/types";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptExpressionNames } from "src/parser/type_script_expression_names";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { TypeScriptObjectAliasDeclarationIndex } from "src/parser/typescript-aliases/type_script_object_alias_declaration_index";
import type { ObjectLiteralReturnFakeObjectCacheContract } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/protocols";
import { TypeScriptRuntimeFakeObjectAssembly } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/registrations/type_script_runtime_fake_object_assembly";
import type { ExpressionNamesContract } from "src/runtime_protocols";
import type { FakeObjectContract, StaticExpressionValuesContract } from "src/shared_services_protocols";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import { TypeScriptStaticExpressionScopeIndex } from "src/parser/type_script_static_expression_scope_index";
import type {
	TypeScriptExpressionAliasesContract,
	TypeScriptObjectAliasDeclarationIndexContract,
} from "src/typescript_runtime_protocols";

/** Responsibilities: _context object caching_, _object cache invalidation_. **/
export class ObjectLiteralReturnFakeObjectCache implements ObjectLiteralReturnFakeObjectCacheContract {
	private readonly _objects_by_context: WeakMap<RuleContextContract, FakeObjectContract>;
	private readonly _ast_adapters: TypeScriptAstAdapterDependencies;

	/** Responsibilities: _static expression values_. **/
	private static_expression_values(
		declaration_index: TypeScriptObjectAliasDeclarationIndexContract,
		expression_names: ExpressionNamesContract,
		expression_aliases: TypeScriptExpressionAliasesContract,
	): StaticExpressionValuesContract {
		const operations = new TypeScriptStaticExpressionOperations(expression_names, this._ast_adapters.expressions);
		return new TypeScriptStaticExpressionValues(
			operations,
			new TypeScriptStaticExpressionScopeIndex(this._ast_adapters.typescript),
			expression_names,
			expression_aliases,
			declaration_index,
		);
	}

	/** Responsibilities: _fake object instance construction_. **/
	private fake_object_instance(): FakeObjectContract {
		const declaration_index = new TypeScriptObjectAliasDeclarationIndex(this._ast_adapters);
		const expression_names = new TypeScriptExpressionNames();
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			declaration_index,
			expression_names,
			this._ast_adapters.expressions,
		);
		const values = this.static_expression_values(declaration_index, expression_names, expression_aliases);
		const assembly = new TypeScriptRuntimeFakeObjectAssembly({
			aliases: declaration_index,
			ast_adapters: this._ast_adapters,
			expression_names,
			expression_aliases,
			values,
		});
		return assembly.fake_object();
	}

	/** Responsibilities: _cache initialization_. **/
	public constructor(ast_adapters: TypeScriptAstAdapterDependencies) {
		this._ast_adapters = ast_adapters;
		this._objects_by_context = new WeakMap();
	}

	/** Responsibilities: _fake object lookup_. **/
	public fake_object(context: RuleContextContract): FakeObjectContract {
		const cached = this._objects_by_context.get(context);
		if (cached !== undefined) {
			return cached;
		}
		const fake_object = this.fake_object_instance();
		this._objects_by_context.set(context, fake_object);
		return fake_object;
	}

	/** Responsibilities: _per-context cache invalidation_. **/
	public clear(context: RuleContextContract): void {
		this._objects_by_context.delete(context);
	}
}
