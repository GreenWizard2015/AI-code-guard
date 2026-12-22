import { TypeScriptCallExpressionInspector } from "src/model/type_script_call_expression_inspector";
import { TypeScriptExpressionAliases } from "src/parser/type_script_expression_aliases";
import { TypeScriptStaticExpressionOperations } from "src/parser/type_script_static_expression_operations";
import { TypeScriptStaticExpressionValues } from "src/parser/type_script_static_expression_values";
import { PlatformApiDetector } from "src/platform_api_detector";
import type { TypeScriptNodeRuntimeDependenciesOptions } from "src/rules/typescript_syntax_types";
import type {
	PlatformApiDetectionContract,
	TypeScriptCallExpressionInspectorContract,
} from "src/typescript_analysis_protocols";
import type { TypeScriptExpressionAliasesContract } from "src/typescript_runtime_protocols";

/** Responsibilities: _runtime syntax dependencies_, _platform API detection_. **/
export class TypeScriptNodeRuntimeDependencies {
	private readonly _platform_api: PlatformApiDetectionContract;
	private readonly _this_aliases: TypeScriptExpressionAliasesContract;
	private readonly _call_expression_inspector: TypeScriptCallExpressionInspectorContract;

	/** Responsibilities: _runtime syntax dependency initialization_. **/
	public constructor(options: TypeScriptNodeRuntimeDependenciesOptions) {
		const expression_aliases = new TypeScriptExpressionAliases(
			"",
			options.declaration_index,
			options.expression_names,
			options.ast_adapters.expressions,
		);
		const operations = new TypeScriptStaticExpressionOperations(
			options.expression_names,
			options.ast_adapters.expressions,
		);
		const static_values = new TypeScriptStaticExpressionValues(
			operations,
			options.scope_index,
			options.expression_names,
			expression_aliases,
			options.declaration_index,
		);
		const call_expression_inspector = new TypeScriptCallExpressionInspector({
			declaration_index: options.declaration_index,
			stored_bind_aliases: options.stored_bind_aliases,
			static_expression_values: static_values,
			expression_aliases: new TypeScriptExpressionAliases(
				"",
				options.declaration_index,
				options.expression_names,
				options.ast_adapters.expressions,
			),
			expression_names: options.expression_names,
			ast_adapters: options.ast_adapters,
		});
		this._platform_api = new PlatformApiDetector({
			module_namespace_imports: options.module_namespace_imports,
			expression_shape: options.ast_adapters.expressions.shape,
			typescript: options.ast_adapters.typescript,
		});
		this._this_aliases = new TypeScriptExpressionAliases(
			"this",
			options.declaration_index,
			options.expression_names,
			options.ast_adapters.expressions,
		);
		this._call_expression_inspector = call_expression_inspector;
	}

	/** Responsibilities: _platform API detection access_. **/
	public platform_api(): PlatformApiDetectionContract {
		return this._platform_api;
	}

	/** Responsibilities: _this alias resolution access_. **/
	public this_aliases(): TypeScriptExpressionAliasesContract {
		return this._this_aliases;
	}

	/** Responsibilities: _call expression inspection access_. **/
	public call_expression_inspector(): TypeScriptCallExpressionInspectorContract {
		return this._call_expression_inspector;
	}
}
