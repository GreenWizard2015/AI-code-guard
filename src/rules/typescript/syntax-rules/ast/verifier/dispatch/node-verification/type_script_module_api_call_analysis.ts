import { TypeScriptIntegrationBindingUsage } from "src/rules/typescript/syntax-rules/ast/verifier/type_script_integration_binding_usage";
import { PYTHON_RESOLVED_STATUS, PYTHON_UNRESOLVED_STATUS } from "src/constants";
import type { TypeScriptAstAdapterDependencies } from "src/type_script_ast_compiler_operation_adapter_protocols";
import type { TypeScriptAstExpressionShapeAdapterProtocol } from "src/type_script_ast_expression_adapter_protocols";
import type { ModuleApiImportsState } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import { TypeScriptModuleApiImports } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/type_script_module_api_imports";
import type { TypeScriptModuleNameResolution } from "src/rules/typescript/syntax-rules/ast/verifier/dispatch/node-verification/types";
import ts from "typescript";

/** Responsibilities: _module API calls_, _binding usage tracking_, _source import state cache_. **/
export class TypeScriptModuleApiCallAnalysis {
	private readonly _imports_by_source: WeakMap<ts.SourceFile, ModuleApiImportsState>;
	private readonly _adapter_bundle: TypeScriptAstAdapterDependencies;
	private readonly _shape: TypeScriptAstExpressionShapeAdapterProtocol;
	private readonly _usage_by_source: WeakMap<ts.SourceFile, TypeScriptIntegrationBindingUsage>;

	/** Responsibilities: _import binding usage_. **/
	private import_reference(binding: ts.Identifier, direct_imports: ReadonlyMap<string, string>): boolean {
		const source_file = binding.getSourceFile();
		let usage = this._usage_by_source.get(source_file);
		if (usage === undefined) {
			usage = new TypeScriptIntegrationBindingUsage(source_file, direct_imports, this._adapter_bundle);
			this._usage_by_source.set(source_file, usage);
		}
		return usage.import_reference(binding);
	}

	/** Responsibilities: _module binding resolution_. **/
	private module_for_binding(
		binding: ts.Identifier,
		state: ModuleApiImportsState,
	): TypeScriptModuleNameResolution {
		const module_name = state.module_names.get(binding.text);
		if (module_name === undefined) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		if (state.direct_imports.has(binding.text)) {
			if (!this.import_reference(binding, state.direct_imports)) {
				return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
			}
		}
		return { kind: PYTHON_RESOLVED_STATUS, module_name };
	}

	/** Responsibilities: _access chain target lookup_. **/
	private access_chain_target(expression: ts.Expression): ts.Expression {
		let target = expression;
		while (true) {
			if (this._shape.is_property_access(target)) {
				target = target.expression;
				continue;
			}
			if (this._shape.is_element_access(target)) {
				target = target.expression;
				continue;
			}
			break;
		}
		return target;
	}

	/** Responsibilities: _module call dependencies_. **/
	public constructor(adapters: TypeScriptAstAdapterDependencies) {
		this._imports_by_source = new WeakMap();
		this._adapter_bundle = adapters;
		this._shape = adapters.expressions.shape;
		this._usage_by_source = new WeakMap();
	}

	/** Responsibilities: _module API call resolution_. **/
	public call_module(call: ts.CallExpression, state: ModuleApiImportsState): TypeScriptModuleNameResolution {
		const expression = call.expression;
		if (this._shape.is_identifier(expression)) {
			if (!state.namespaces.has(expression.text) && !state.functions.has(expression.text)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
			}
			return this.module_for_binding(expression, state);
		}
		const target = this.access_chain_target(expression);
		if (!this._shape.is_identifier(target) || !state.namespaces.has(target.text)) {
			return { kind: PYTHON_UNRESOLVED_STATUS, module_name: "" };
		}
		return this.module_for_binding(target, state);
	}

	/** Responsibilities: _module call lookup_. **/
	public module_name(call: ts.CallExpression): TypeScriptModuleNameResolution {
		const source_file = call.getSourceFile();
		let state = this._imports_by_source.get(source_file);
		if (state === undefined) {
			const imports = new TypeScriptModuleApiImports(this._adapter_bundle, source_file);
			imports.collect_imports();
			state = imports.resolve_aliases();
			this._imports_by_source.set(source_file, state);
		}
		return this.call_module(call, state);
	}
}
