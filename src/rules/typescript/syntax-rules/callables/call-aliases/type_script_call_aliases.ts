import type { ReadonlyStringMap } from "src/analysis_types";
import { TypeScriptCallAliasIndex } from "src/rules/typescript/syntax-rules/callables/call-aliases/type_script_call_alias_index";
import type { BindingAliasesContract, CallAliasesContract, ExpressionNamesContract } from "src/runtime_protocols";
import type { SourceFileReadonlyStringMapCache } from "src/source_types";
import type { TypeScriptModuleAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type ts from "typescript";

/** Responsibilities: _invocation aliases_, _scope-aware aliases_. **/
export class TypeScriptCallAliases implements CallAliasesContract {
	private readonly _expression_names: ExpressionNamesContract;
	private readonly _binding_aliases: BindingAliasesContract;
	private readonly _cache: SourceFileReadonlyStringMapCache;
	private readonly _typescript: TypeScriptModuleAdapterDependencies;

	/** Responsibilities: _invocation alias map_. **/
	/** Responsibilities: _alias state_. **/
	public constructor(
		expression_names: ExpressionNamesContract,
		binding_aliases: BindingAliasesContract,
		typescript: TypeScriptModuleAdapterDependencies,
	) {
		this._cache = new WeakMap<ts.SourceFile, ReadonlyStringMap>();
		this._expression_names = expression_names;
		this._binding_aliases = binding_aliases;
		this._typescript = typescript;
	}

	/** Responsibilities: _alias map_. **/
	public names(source_file: ts.SourceFile): ReadonlyMap<string, string> {
		const cached = this._cache.get(source_file);
		if (cached !== undefined) {
			return cached;
		}
		const index = new TypeScriptCallAliasIndex(this._expression_names, this._binding_aliases, this._typescript);
		index.collect(source_file);
		const aliases = index.names();
		this._cache.set(source_file, aliases);
		return aliases;
	}

	/** Responsibilities: _invocation names_. **/
	public call_name(call: ts.CallExpression): string {
		return this._typescript.syntax.identifier(call.expression).visit(
			(identifier) => identifier.text,
			() =>
				this._typescript.expression_shape.property_access_expression(call.expression).visit(
					(property_access) => property_access.name.text,
					() => "",
				),
		);
	}
}
